'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useAuth } from '@/lib/auth-context';
import { submitFeedback, type FeedbackCategory } from '@/lib/feedback';
import { Button } from '@/components/ui/Button';

const CATEGORIES: { key: FeedbackCategory; label: string; emoji: string }[] = [
  { key: 'idea', label: 'Idea', emoji: '💡' },
  { key: 'bug', label: 'Bug', emoji: '🐛' },
  { key: 'praise', label: 'Praise', emoji: '💚' },
  { key: 'other', label: 'Other', emoji: '💬' },
];

export default function FeedbackPage() {
  const { user } = useAuth();
  const [category, setCategory] = useState<FeedbackCategory>('idea');
  const [message, setMessage] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);

  const submit = async () => {
    if (!user) return;
    setSaving(true);
    setError(null);
    const res = await submitFeedback(user.id, category, message);
    setSaving(false);
    if (res.ok) {
      setSent(true);
      setMessage('');
    } else {
      setError(res.message);
    }
  };

  if (sent) {
    return (
      <div className="mx-auto max-w-xl">
        <div className="rounded-[14px] border border-line bg-surface p-10 text-center">
          <div className="text-4xl">💚</div>
          <h1 className="mt-3 text-2xl font-black tracking-tight text-ink">Thank you</h1>
          <p className="mx-auto mt-1 max-w-sm text-muted">
            Your feedback went straight to the team. It genuinely shapes what we build next.
          </p>
          <div className="mt-6 flex justify-center gap-3">
            <button
              onClick={() => setSent(false)}
              className="rounded-full border border-line px-5 py-2.5 text-sm font-bold text-ink transition hover:bg-surface-2"
            >
              Send another
            </button>
            <Link href="/feed" className="rounded-full bg-accent px-5 py-2.5 text-sm font-extrabold text-accent-fg transition hover:brightness-105">
              Back to feed
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-xl">
      <h1 className="text-3xl font-black tracking-tight text-ink">Send feedback</h1>
      <p className="mt-1 text-muted">Found a bug, have an idea, or just want to say hi? We read everything.</p>

      <div className="mt-6">
        <p className="micro-label mb-2 text-faint">TYPE</p>
        <div className="flex flex-wrap gap-2">
          {CATEGORIES.map((c) => (
            <button
              key={c.key}
              onClick={() => setCategory(c.key)}
              className={
                'rounded-full border px-4 py-2 text-sm font-bold transition ' +
                (category === c.key ? 'border-accent-ink bg-accent-soft text-ink' : 'border-line bg-surface text-muted hover:text-ink')
              }
            >
              <span className="mr-1">{c.emoji}</span>
              {c.label}
            </button>
          ))}
        </div>
      </div>

      <div className="mt-5">
        <p className="micro-label mb-2 text-faint">MESSAGE</p>
        <textarea
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          rows={6}
          maxLength={2000}
          placeholder="Tell us what's on your mind…"
          className="w-full resize-none rounded-lg border border-line bg-surface px-3.5 py-3 text-[15px] text-ink placeholder:text-faint outline-none focus:border-accent-ink focus:ring-2 focus:ring-accent-soft"
        />
        <p className="mt-1 text-right text-xs text-faint">{message.length}/2000</p>
      </div>

      {error ? <p className="mt-2 text-sm font-medium text-down">{error}</p> : null}

      <Button fullWidth loading={saving} disabled={!message.trim()} onClick={submit} className="mt-4">
        Send feedback
      </Button>
    </div>
  );
}
