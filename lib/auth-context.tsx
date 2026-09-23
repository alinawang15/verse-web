'use client';

import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import type { Session, User } from '@supabase/supabase-js';
import * as Sentry from '@sentry/nextjs';
import { supabase } from './supabase';
import { syncUserTimezone } from './streaks';

export type Profile = {
  id: string;
  username: string | null;
  display_name: string | null;
  avatar_url: string | null;
  bio: string | null;
  weekly_goal_pages: number | null;
  onboarded_at: string | null;
};

const PROFILE_COLS =
  'id, username, display_name, avatar_url, bio, weekly_goal_pages, onboarded_at';

type ProfilePatch = Partial<
  Pick<Profile, 'display_name' | 'bio' | 'avatar_url' | 'weekly_goal_pages' | 'onboarded_at'>
>;

type AuthState = {
  session: Session | null;
  user: User | null;
  profile: Profile | null;
  loading: boolean;
  signingIn: boolean;
  error: string | null;
  signUp: (args: {
    email: string;
    password: string;
    username: string;
    displayName: string;
  }) => Promise<{ needsConfirmation: boolean }>;
  signIn: (args: { email: string; password: string }) => Promise<void>;
  signInWithGoogle: () => Promise<void>;
  resendConfirmation: (email: string) => Promise<{ ok: true } | { ok: false; message: string }>;
  sendPasswordReset: (email: string) => Promise<{ ok: true } | { ok: false; message: string }>;
  updatePassword: (password: string) => Promise<{ ok: true } | { ok: false; message: string }>;
  signOut: () => Promise<void>;
  refreshProfile: () => Promise<void>;
  updateProfile: (patch: ProfilePatch) => Promise<{ ok: true } | { ok: false; message: string }>;
};

async function ensureProfileRow(
  user: User,
  extras?: { username?: string; displayName?: string }
): Promise<Profile | null> {
  const { data: existing } = await supabase
    .from('users')
    .select(PROFILE_COLS)
    .eq('id', user.id)
    .maybeSingle();

  if (existing) return existing as Profile;

  // Fall back to metadata captured at signUp (survives the email-confirmation
  // round-trip), or to what an OAuth provider like Google returns.
  const meta = (user.user_metadata ?? {}) as {
    username?: string;
    display_name?: string;
    full_name?: string;
    name?: string;
    avatar_url?: string;
    picture?: string;
  };
  // A provided username (email/password signup) is used as-is; an auto-derived
  // one gets a short id suffix so two people with the same email prefix (or an
  // OAuth signup, which supplies no username) can't collide and get locked out.
  const providedUsername = extras?.username ?? meta.username;
  const fallbackBase =
    (user.email?.split('@')[0] ?? 'reader').toLowerCase().replace(/[^a-z0-9_]/g, '') || 'reader';
  const username = providedUsername ?? `${fallbackBase}_${user.id.slice(0, 4)}`;
  const displayName =
    extras?.displayName ?? meta.display_name ?? meta.full_name ?? meta.name ?? username;
  const avatarUrl = meta.avatar_url ?? meta.picture ?? null;

  const { data, error } = await supabase
    .from('users')
    .insert({ id: user.id, username, display_name: displayName, avatar_url: avatarUrl })
    .select(PROFILE_COLS)
    .single();

  if (error) {
    console.warn('Failed to create profile row:', error.message);
    return null;
  }
  return data as Profile;
}

const AuthContext = createContext<AuthState>({
  session: null,
  user: null,
  profile: null,
  loading: true,
  signingIn: false,
  error: null,
  signUp: async () => ({ needsConfirmation: false }),
  signIn: async () => {},
  signInWithGoogle: async () => {},
  resendConfirmation: async () => ({ ok: false, message: 'not ready' }),
  sendPasswordReset: async () => ({ ok: false, message: 'not ready' }),
  updatePassword: async () => ({ ok: false, message: 'not ready' }),
  signOut: async () => {},
  refreshProfile: async () => {},
  updateProfile: async () => ({ ok: false, message: 'not ready' }),
});

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);
  const [signingIn, setSigningIn] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;

    const hydrate = async (next: Session | null) => {
      let nextProfile: Profile | null = null;
      if (next?.user) {
        nextProfile = await ensureProfileRow(next.user);
        void syncUserTimezone(next.user.id);
      }
      if (!active) return;
      // Tag error reports with the user id only (no email or name).
      Sentry.setUser(next?.user ? { id: next.user.id } : null);
      setSession(next);
      setProfile(nextProfile);
      setLoading(false);
    };

    supabase.auth.getSession().then(({ data }) => hydrate(data.session ?? null));

    const { data: sub } = supabase.auth.onAuthStateChange((_event, next) => {
      void hydrate(next);
    });

    return () => {
      active = false;
      sub.subscription.unsubscribe();
    };
  }, []);

  const signUp = useCallback<AuthState['signUp']>(async ({ email, password, username, displayName }) => {
    setSigningIn(true);
    setError(null);
    try {
      const emailRedirectTo =
        typeof window !== 'undefined' ? `${window.location.origin}/auth/callback` : undefined;
      const { data, error: err } = await supabase.auth.signUp({
        email,
        password,
        options: {
          emailRedirectTo,
          // Stash the desired profile fields so the confirmation callback can
          // create the row even though this browser never gets a session.
          data: { username, display_name: displayName },
        },
      });
      if (err) throw err;
      // If confirmation is required, there's no session yet — the users row is
      // created after the emailed link lands on /auth/callback (or on first
      // real sign-in). If confirmation is OFF, we have a session now.
      if (data.session && data.user) {
        await ensureProfileRow(data.user, { username, displayName });
        return { needsConfirmation: false };
      }
      return { needsConfirmation: true };
    } catch (e) {
      const message = e instanceof Error ? e.message : 'Sign-up failed';
      setError(message);
      throw e;
    } finally {
      setSigningIn(false);
    }
  }, []);

  const signInWithGoogle = useCallback<AuthState['signInWithGoogle']>(async () => {
    setSigningIn(true);
    setError(null);
    // Send the user to Google, then back to /auth/callback (which exchanges the
    // code for a session). New users land on /feed and the app's onboarding gate
    // routes them into onboarding; returning users go straight to the feed.
    const redirectTo =
      typeof window !== 'undefined'
        ? `${window.location.origin}/auth/callback?next=/feed`
        : undefined;
    const { error: err } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo },
    });
    // On success the browser redirects to Google, so we only reach here on error.
    if (err) {
      setError(err.message);
      setSigningIn(false);
    }
  }, []);

  const resendConfirmation = useCallback<AuthState['resendConfirmation']>(async (email) => {
    const emailRedirectTo =
      typeof window !== 'undefined' ? `${window.location.origin}/auth/callback` : undefined;
    const { error: err } = await supabase.auth.resend({
      type: 'signup',
      email,
      options: { emailRedirectTo },
    });
    if (err) return { ok: false, message: err.message };
    return { ok: true };
  }, []);

  const sendPasswordReset = useCallback<AuthState['sendPasswordReset']>(async (email) => {
    // The reset link routes through /auth/callback (which sets a recovery
    // session), then on to /reset-password where the user picks a new password.
    const redirectTo =
      typeof window !== 'undefined'
        ? `${window.location.origin}/auth/callback?next=/reset-password`
        : undefined;
    const { error: err } = await supabase.auth.resetPasswordForEmail(email, { redirectTo });
    if (err) return { ok: false, message: err.message };
    return { ok: true };
  }, []);

  const updatePassword = useCallback<AuthState['updatePassword']>(async (password) => {
    const { error: err } = await supabase.auth.updateUser({ password });
    if (err) return { ok: false, message: err.message };
    return { ok: true };
  }, []);

  const signIn = useCallback<AuthState['signIn']>(async ({ email, password }) => {
    setSigningIn(true);
    setError(null);
    try {
      const { error: err } = await supabase.auth.signInWithPassword({ email, password });
      if (err) throw err;
    } catch (e) {
      const message = e instanceof Error ? e.message : 'Sign-in failed';
      setError(message);
      throw e;
    } finally {
      setSigningIn(false);
    }
  }, []);

  const signOut = useCallback(async () => {
    await supabase.auth.signOut();
    setSession(null);
    setProfile(null);
  }, []);

  const refreshProfile = useCallback(async () => {
    const user = session?.user;
    if (!user) return;
    const { data } = await supabase
      .from('users')
      .select(PROFILE_COLS)
      .eq('id', user.id)
      .maybeSingle();
    if (data) setProfile(data as Profile);
  }, [session]);

  const updateProfile = useCallback<AuthState['updateProfile']>(
    async (patch) => {
      const user = session?.user;
      if (!user) return { ok: false, message: 'Not signed in' };
      // Backfill onboarded_at so profile edits don't bounce the user back into onboarding.
      const effectivePatch =
        profile && !profile.onboarded_at && patch.onboarded_at === undefined
          ? { ...patch, onboarded_at: new Date().toISOString() }
          : patch;
      const { data, error: err } = await supabase
        .from('users')
        .update(effectivePatch)
        .eq('id', user.id)
        .select(PROFILE_COLS)
        .maybeSingle();
      if (err) return { ok: false, message: err.message };
      if (!data) return { ok: false, message: 'No profile row found for this user' };
      setProfile(data as Profile);
      return { ok: true };
    },
    [session, profile]
  );

  return (
    <AuthContext.Provider
      value={{
        session,
        user: session?.user ?? null,
        profile,
        loading,
        signingIn,
        error,
        signUp,
        signIn,
        signInWithGoogle,
        resendConfirmation,
        sendPasswordReset,
        updatePassword,
        signOut,
        refreshProfile,
        updateProfile,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
