'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/lib/auth-context';
import { TextField } from '@/components/ui/Field';
import { Button } from '@/components/ui/Button';

export default function LoginPage() {
  const router = useRouter();
  const { signIn, signingIn, error, session, profile, loading } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  // Already signed in → move along.
  useEffect(() => {
    if (loading || !session) return;
    router.replace(profile?.onboarded_at ? '/feed' : '/onboarding');
  }, [loading, session, profile, router]);

  const canSubmit = email.length > 3 && password.length >= 6 && !signingIn;

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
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

      {error ? <p className="mt-3 text-sm font-medium text-down">{error}</p> : null}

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
