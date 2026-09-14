'use client';

import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import type { Session, User } from '@supabase/supabase-js';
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
  }) => Promise<void>;
  signIn: (args: { email: string; password: string }) => Promise<void>;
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

  const username = extras?.username ?? user.email?.split('@')[0] ?? user.id.slice(0, 8);
  const displayName = extras?.displayName ?? username;

  const { data, error } = await supabase
    .from('users')
    .insert({ id: user.id, username, display_name: displayName })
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
  signUp: async () => {},
  signIn: async () => {},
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
      const { data, error: err } = await supabase.auth.signUp({ email, password });
      if (err) throw err;
      if (data.user) {
        await ensureProfileRow(data.user, { username, displayName });
      }
    } catch (e) {
      const message = e instanceof Error ? e.message : 'Sign-up failed';
      setError(message);
      throw e;
    } finally {
      setSigningIn(false);
    }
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
