'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/lib/auth-context';
import { TextField } from '@/components/ui/Field';
import { Button } from '@/components/ui/Button';
import { GoogleSignInButton } from '@/components/GoogleSignInButton';
import { useQueryParam } from '@/lib/useQueryParam';

export default function LoginPage() {
  const router = useRouter();
  const { signIn, resendConfirmation, signingIn, error, session, profile, loading } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  // An error passed back from the email-confirmation callback shows until the
  // next submit replaces it (undefined = not yet replaced).
  const callbackError = useQueryParam('error');
  const [ownNotice, setNotice] = useState<string | null | undefined>(undefined);
  const notice = ownNotice === undefined ? callbackError : ownNotice;
  const [resendNote, setResendNote] = useState<string | null>(null);

  // Already signed in → move along.
  useEffect(() => {
    if (loading || !session) return;
    router.replace(profile?.onboarded_at ? '/feed' : '/onboarding');
  }, [loading, session, profile, router]);

  const canSubmit = email.length > 3 && password.length >= 6 && !signingIn;
  const unconfirmed = !!error && /not confirmed/i.test(error);

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setNotice(null);
    try {
      await signIn({ email: email.trim(), password });
    } catch {
      /* error surfaced from context */
    }
  };

  return (
    <form onSubmit={onSubmit}>
      <p className="micro-label mb-6 text-accent-ink">VERSE</p>
      <h1 className="text-4xl font-black tracking-tight text-ink">Welcome back</h1>
      <p className="mt-1 mb-8 text-muted">Log in to keep your streak alive.</p>

      <GoogleSignInButton />

      <div className="my-6 flex items-center gap-3">
        <span className="h-px flex-1 bg-line" />
        <span className="micro-label text-faint">or</span>
        <span className="h-px flex-1 bg-line" />
      </div>

      <div className="space-y-3">
        <TextField
          type="email"
          placeholder="Email"
          autoComplete="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        />
        <TextField
          type="password"
          placeholder="Password"
          autoComplete="current-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
      </div>

      <div className="mt-2 text-right">
        <Link href="/forgot-password" className="text-sm font-bold text-muted transition hover:text-ink">
          Forgot password?
        </Link>
      </div>

      {notice ? <p className="mt-3 text-sm font-medium text-warn">{notice}</p> : null}
      {error ? <p className="mt-3 text-sm font-medium text-down">{error}</p> : null}

      {unconfirmed ? (
        <button
          type="button"
          onClick={async () => {
            const res = await resendConfirmation(email.trim());
            setResendNote(res.ok ? 'Confirmation email sent. Check your inbox.' : res.message);
          }}
          className="mt-2 text-sm font-extrabold text-accent-ink"
        >
          Resend confirmation email
        </button>
      ) : null}
      {resendNote ? <p className="mt-2 text-sm text-muted">{resendNote}</p> : null}

      <Button type="submit" fullWidth loading={signingIn} disabled={!canSubmit} className="mt-5">
        Log in
      </Button>

      <p className="mt-8 text-center text-sm text-muted">
        New here?{' '}
        <Link href="/signup" className="font-extrabold text-accent-ink">
          Create an account
        </Link>
      </p>
    </form>
  );
}
