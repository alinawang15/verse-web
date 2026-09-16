'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useAuth } from '@/lib/auth-context';
import { TextField } from '@/components/ui/Field';
import { Button } from '@/components/ui/Button';

export default function ForgotPasswordPage() {
  const { sendPasswordReset } = useAuth();
  const [email, setEmail] = useState('');
  const [sending, setSending] = useState(false);
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const canSubmit = email.length > 3 && !sending;

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSending(true);
    const res = await sendPasswordReset(email.trim());
    setSending(false);
    if (res.ok) setSentTo(email.trim());
    else setError(res.message);
  };

  if (sentTo) {
    return (
      <div>
        <p className="micro-label mb-6 text-accent-ink">VERSE</p>
        <h1 className="text-4xl font-black tracking-tight text-ink">Check your inbox</h1>
        <p className="mt-3 text-muted">
          If an account exists for <strong className="font-bold text-ink">{sentTo}</strong>, we sent a
          link to reset your password. Use it soon, since it expires after a little while.
        </p>
        <div className="mt-8">
          <Link href="/login" className="text-sm font-bold text-accent-ink">
            Back to log in
          </Link>
        </div>
      </div>
    );
  }

  return (
    <form onSubmit={onSubmit}>
      <p className="micro-label mb-6 text-accent-ink">VERSE</p>
      <h1 className="text-4xl font-black tracking-tight text-ink">Reset your password</h1>
      <p className="mt-1 mb-8 text-muted">Enter your email and we will send you a reset link.</p>

      <TextField
        type="email"
        placeholder="Email"
        autoComplete="email"
        value={email}
        onChange={(e) => setEmail(e.target.value)}
      />

      {error ? <p className="mt-3 text-sm font-medium text-down">{error}</p> : null}

      <Button type="submit" fullWidth loading={sending} disabled={!canSubmit} className="mt-5">
        Send reset link
      </Button>

      <p className="mt-8 text-center text-sm text-muted">
        Remembered it?{' '}
        <Link href="/login" className="font-extrabold text-accent-ink">
          Log in
        </Link>
      </p>
    </form>
  );
}
