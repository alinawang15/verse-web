'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/lib/auth-context';
import { TextField } from '@/components/ui/Field';
import { Button } from '@/components/ui/Button';

export default function ResetPasswordPage() {
  const router = useRouter();
  const { session, loading, updatePassword } = useAuth();
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  // The reset link lands here with a recovery session already set by the
  // callback. No session (once loading resolves) means the link was bad or old.
  const noSession = !loading && !session;
  const canSubmit = password.length >= 6 && password === confirm && !saving;

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (password !== confirm) {
      setError('Passwords do not match.');
      return;
    }
    setSaving(true);
    const res = await updatePassword(password);
    setSaving(false);
    if (res.ok) {
      setDone(true);
      setTimeout(() => router.replace('/feed'), 1200);
    } else {
      setError(res.message);
    }
  };

  if (done) {
    return (
      <div>
        <p className="micro-label mb-6 text-accent-ink">VERSE</p>
        <h1 className="text-4xl font-black tracking-tight text-ink">Password updated</h1>
        <p className="mt-3 text-muted">You are all set. Taking you to your feed.</p>
      </div>
    );
  }

  if (noSession) {
    return (
      <div>
        <p className="micro-label mb-6 text-accent-ink">VERSE</p>
        <h1 className="text-4xl font-black tracking-tight text-ink">Link expired</h1>
        <p className="mt-3 text-muted">
          This password reset link is invalid or has expired. Request a new one to try again.
        </p>
        <div className="mt-8">
          <Link href="/forgot-password" className="text-sm font-bold text-accent-ink">
            Send a new link
          </Link>
        </div>
      </div>
    );
  }

  return (
    <form onSubmit={onSubmit}>
      <p className="micro-label mb-6 text-accent-ink">VERSE</p>
      <h1 className="text-4xl font-black tracking-tight text-ink">Choose a new password</h1>
      <p className="mt-1 mb-8 text-muted">Pick something you will remember this time.</p>

      <div className="space-y-3">
        <TextField
          type="password"
          placeholder="New password (min 6 chars)"
          autoComplete="new-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
        <TextField
          type="password"
          placeholder="Confirm new password"
          autoComplete="new-password"
          value={confirm}
          onChange={(e) => setConfirm(e.target.value)}
        />
      </div>

      {error ? <p className="mt-3 text-sm font-medium text-down">{error}</p> : null}

      <Button type="submit" fullWidth loading={saving} disabled={!canSubmit} className="mt-5">
        Update password
      </Button>
    </form>
  );
}
