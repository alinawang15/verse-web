'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/lib/auth-context';
import { Button } from '@/components/ui/Button';
import {
  GOAL_PRESETS,
  DEFAULT_GOAL,
  setAnnualGoal,
  suggestGoalFromHistory,
} from '@/lib/goals';

export default function OnboardingPage() {
  const router = useRouter();
  const { session, user, profile, loading, updateProfile } = useAuth();
  const year = new Date().getFullYear();

  const [target, setTarget] = useState<number>(DEFAULT_GOAL);
  const [suggestion, setSuggestion] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);

  // Auth gating for this standalone (non-(app)) route.
  useEffect(() => {
    if (loading) return;
    if (!session) router.replace('/login');
    else if (profile?.onboarded_at) router.replace('/feed');
  }, [loading, session, profile, router]);

  // Smart suggestion from any imported history (no-op for fresh signups).
  useEffect(() => {
    if (!user?.id) return;
    let cancelled = false;
    void suggestGoalFromHistory(user.id).then((s) => {
      if (cancelled || s == null) return;
      setSuggestion(s);
      setTarget(s);
    });
    return () => {
      cancelled = true;
    };
  }, [user?.id]);

  const finish = async (chosen: number) => {
    if (!user?.id || saving) return;
    setSaving(true);
    const t = chosen > 0 ? chosen : DEFAULT_GOAL;
    await setAnnualGoal(user.id, t, year);
    await updateProfile({ onboarded_at: new Date().toISOString() });
    router.replace('/feed');
  };

  const firstName = (profile?.display_name ?? '').split(' ')[0];

  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-md flex-col justify-center px-6 py-12">
      <p className="micro-label mb-4 text-accent-ink">WELCOME{firstName ? `, ${firstName.toUpperCase()}` : ''}</p>
      <h1 className="text-4xl font-black leading-tight tracking-tight text-ink">
        Set your {year} reading goal
      </h1>
      <p className="mt-2 text-muted">
        A <strong className="font-bold text-ink">verse</strong> is Verse&rsquo;s reading unit — a
        normalized chunk of words, so a page of dense nonfiction counts for more than a page of
        dialogue. How many do you want to read this year? You can change this anytime.
      </p>

      <div className="mt-8 space-y-3">
        {GOAL_PRESETS.map((preset) => {
          const active = target === preset.value;
          return (
            <button
              key={preset.value}
              onClick={() => setTarget(preset.value)}
              className={
                'flex w-full items-center justify-between rounded-[14px] border-2 px-4 py-4 text-left transition ' +
                (active
                  ? 'border-accent-ink bg-accent-soft'
                  : 'border-line bg-surface hover:border-faint')
              }
            >
              <div>
                <div className="text-[15px] font-extrabold text-ink">{preset.label}</div>
                <div className="mt-0.5 text-sm text-muted">{preset.hint}</div>
              </div>
              {suggestion === preset.value ? (
                <span className="micro-label rounded-full bg-accent px-2 py-1 text-accent-fg">
                  SUGGESTED
                </span>
              ) : active ? (
                <span className="text-accent-ink">✓</span>
              ) : null}
            </button>
          );
        })}
      </div>

      <div className="mt-8 space-y-3">
        <Button fullWidth loading={saving} onClick={() => finish(target)}>
          Set goal · {target.toLocaleString()} verses
        </Button>
        <button
          onClick={() => finish(DEFAULT_GOAL)}
          disabled={saving}
          className="w-full py-1 text-center text-sm font-bold text-faint transition hover:text-muted disabled:opacity-50"
        >
          Skip for now
        </button>
      </div>
    </div>
  );
}
