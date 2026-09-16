'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/lib/auth-context';
import { TextField } from '@/components/ui/Field';
import { Button } from '@/components/ui/Button';
import { GoogleSignInButton } from '@/components/GoogleSignInButton';

export default function SignupPage() {
  const router = useRouter();
  const { signUp, resendConfirmation, signingIn, error, session, profile, loading } = useAuth();
  const [displayName, setDisplayName] = useState('');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [resendNote, setResendNote] = useState<string | null>(null);

  useEffect(() => {
    if (loading || !session) return;
    router.replace(profile?.onboarded_at ? '/feed' : '/onboarding');
  }, [loading, session, profile, router]);

  const canSubmit =
    displayName.trim().length > 0 &&
    username.trim().length >= 3 &&
    email.length > 3 &&
    password.length >= 6 &&
    !signingIn;

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const { needsConfirmation } = await signUp({
        email: email.trim(),
        password,
        username: username.trim().toLowerCase(),
        displayName: displayName.trim(),
      });
      if (needsConfirmation) setSentTo(email.trim());
      // Otherwise the session effect above redirects into onboarding.
    } catch {
      /* error surfaced from context */
    }
  };

  if (sentTo) {
    return (
      <div>
        <p className="micro-label mb-6 text-accent-ink">VERSE</p>
        <h1 className="text-4xl font-black tracking-tight text-ink">Check your inbox</h1>
        <p className="mt-3 text-muted">
          We sent a confirmation link to{' '}
          <strong className="font-bold text-ink">{sentTo}</strong>. Click it to activate your
          account, then come back and log in.
        </p>
        <div className="mt-8 space-y-3">
          <Button
            variant="secondary"
            fullWidth
            onClick={async () => {
              const res = await resendConfirmation(sentTo);
              setResendNote(res.ok ? 'Sent again. Check your inbox.' : res.message);
            }}
          >
            Resend confirmation email
          </Button>
          <Link
            href="/login"
            className="block w-full py-1 text-center text-sm font-bold text-accent-ink"
          >
            Back to log in
          </Link>
        </div>
        {resendNote ? <p className="mt-3 text-center text-sm text-muted">{resendNote}</p> : null}
      </div>
    );
  }

  return (
    <form onSubmit={onSubmit}>
      <p className="micro-label mb-6 text-accent-ink">VERSE</p>
      <h1 className="text-4xl font-black tracking-tight text-ink">Create your account</h1>
      <p className="mt-1 mb-8 text-muted">Track pages. Compete with friends.</p>

      <GoogleSignInButton label="Sign up with Google" />

      <div className="my-6 flex items-center gap-3">
        <span className="h-px flex-1 bg-line" />
        <span className="micro-label text-faint">or</span>
        <span className="h-px flex-1 bg-line" />
      </div>

      <div className="space-y-3">
        <TextField
          placeholder="Display name"
          autoComplete="name"
          value={displayName}
          onChange={(e) => setDisplayName(e.target.value)}
        />
        <TextField
          placeholder="Username"
          autoCapitalize="none"
          autoCorrect="off"
          value={username}
          onChange={(e) => setUsername(e.target.value)}
        />
        <TextField
          type="email"
          placeholder="Email"
          autoComplete="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        />
        <TextField
          type="password"
          placeholder="Password (min 6 chars)"
          autoComplete="new-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
      </div>

      {error ? <p className="mt-3 text-sm font-medium text-down">{error}</p> : null}

      <Button type="submit" fullWidth loading={signingIn} disabled={!canSubmit} className="mt-5">
        Create account
      </Button>

      <p className="mt-8 text-center text-sm text-muted">
        Already have one?{' '}
        <Link href="/login" className="font-extrabold text-accent-ink">
          Log in
        </Link>
      </p>
    </form>
  );
}
