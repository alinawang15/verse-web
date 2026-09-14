'use client';

import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { useAuth } from '@/lib/auth-context';
import { Button } from '@/components/ui/Button';
import { TextField } from '@/components/ui/Field';
import { Cover } from '@/components/Cover';
import { Avatar } from '@/components/Avatar';
import {
  searchOpenLibrary,
  addToLibrary,
  getReadingBooks,
  coverUrl,
  type OpenLibraryResult,
} from '@/lib/books';
import { followUser, unfollowUser } from '@/lib/social';
import { getFriendRecommendations } from '@/lib/profile';
import { GOAL_PRESETS, DEFAULT_GOAL, setAnnualGoal, suggestGoalFromHistory } from '@/lib/goals';

const TOTAL_STEPS = 6; // 3 intro slides + books + follow + goal

export default function OnboardingPage() {
  const router = useRouter();
  const { session, user, profile, loading, updateProfile } = useAuth();
  const [step, setStep] = useState(0);
  // `?preview=1` lets an already-onboarded user re-walk the flow to review it.
  const [preview, setPreview] = useState(false);
  useEffect(() => {
    setPreview(new URLSearchParams(window.location.search).has('preview'));
  }, []);

  useEffect(() => {
    if (loading) return;
    if (!session) router.replace('/login');
    else if (profile?.onboarded_at && !preview) router.replace('/feed');
  }, [loading, session, profile, router, preview]);

  const next = () => setStep((s) => Math.min(TOTAL_STEPS - 1, s + 1));
  const back = () => setStep((s) => Math.max(0, s - 1));

  const finish = async (goal: number) => {
    if (!user?.id) return;
    await setAnnualGoal(user.id, goal > 0 ? goal : DEFAULT_GOAL, new Date().getFullYear());
    await updateProfile({ onboarded_at: new Date().toISOString() });
    router.replace('/feed');
  };

  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-md flex-col px-6 py-6">
      {/* progress */}
      <div className="flex items-center gap-1.5">
        {Array.from({ length: TOTAL_STEPS }).map((_, i) => (
          <div
            key={i}
            className={'h-1.5 flex-1 rounded-full transition ' + (i <= step ? 'bg-accent-ink' : 'bg-surface-2')}
          />
        ))}
      </div>

      <div className="flex flex-1 flex-col pt-8">
        {step <= 2 ? (
          <IntroSlides slide={step} onNext={next} onSkip={() => setStep(3)} />
        ) : step === 3 ? (
          <BooksStep userId={user?.id} onNext={next} onBack={back} />
        ) : step === 4 ? (
          <FollowStep userId={user?.id} onNext={next} onBack={back} />
        ) : (
          <GoalStep userId={user?.id} firstName={(profile?.display_name ?? '').split(' ')[0]} onFinish={finish} onBack={back} />
        )}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------- Intro */

const SLIDES = [
  {
    eyebrow: 'THE HOOK',
    title: ['You read alone.', 'You don’t have to.'],
    body: 'Every run has Strava. Every workout has a tracker. Your reading life deserves the same energy. Verse turns pages into progress you can see, share, and compete on.',
    visual: <HookVisual />,
  },
  {
    eyebrow: 'THE MECHANIC',
    title: ['Same book.', 'Same race.'],
    accent: 'No matter the edition.',
    body: 'We measure in verses, not pages. One verse is 250 words — whether you’re on Kindle, paperback, or audiobook. Your friend with the large-print edition doesn’t get a head start.',
    visual: <MechanicVisual />,
  },
  {
    eyebrow: 'THE SOCIAL PULL',
    title: ['Your friends are', 'reading without you.'],
    body: 'See what they’re into. Prop their sessions. Climb the weekly leaderboard. Break your streak and they’ll know. The best accountability partner is a little friendly competition.',
    visual: <SocialVisual />,
  },
];

function IntroSlides({ slide, onNext, onSkip }: { slide: number; onNext: () => void; onSkip: () => void }) {
  const s = SLIDES[slide];
  const isLast = slide === 2;
  return (
    <div className="flex flex-1 flex-col">
      <div className="flex justify-end">
        <button onClick={onSkip} className="text-sm font-bold text-muted hover:text-ink">
          Skip
        </button>
      </div>
      <div className="flex h-56 items-center justify-center py-4">{s.visual}</div>
      <div className="mt-auto">
        <div className="mb-3 flex items-center gap-2">
          <span className="h-0.5 w-4 rounded bg-accent-ink" />
          <span className="micro-label text-accent-ink">{s.eyebrow}</span>
        </div>
        <h1 className="text-4xl font-black leading-[0.95] tracking-tight text-ink">
          {s.title.map((line) => (
            <span key={line} className="block">
              {line}
            </span>
          ))}
          {s.accent ? <span className="block text-accent-ink">{s.accent}</span> : null}
        </h1>
        <p className="mt-4 text-[15px] leading-relaxed text-muted">{s.body}</p>
      </div>
      <div className="mt-6 flex items-center justify-between pb-2">
        <div className="flex gap-1.5">
          {SLIDES.map((_, i) => (
            <span key={i} className={'h-2 rounded-full transition-all ' + (i === slide ? 'w-6 bg-accent-ink' : 'w-2 bg-surface-2')} />
          ))}
        </div>
        <button
          onClick={onNext}
          className={
            'rounded-full px-6 py-3 text-sm font-extrabold transition ' +
            (isLast ? 'bg-accent text-accent-fg hover:brightness-105' : 'bg-ink text-paper hover:opacity-90')
          }
        >
          {isLast ? 'Let’s go →' : 'Next →'}
        </button>
      </div>
    </div>
  );
}

function HookVisual() {
  const bars = [62, 84, 28, 96, 70, 110, 88];
  const max = Math.max(...bars);
  return (
    <div className="flex h-full w-full items-end justify-center gap-2.5">
      {bars.map((h, i) => {
        const hero = i === 5;
        return (
          <div key={i} className="flex flex-col items-center gap-1.5">
            <div
              className={'w-7 rounded ' + (hero ? 'bg-accent' : 'bg-ink')}
              style={{ height: `${(h / max) * 150}px` }}
            />
            <span className={'micro-label ' + (hero ? 'text-accent-ink' : 'text-faint')}>
              {['M', 'T', 'W', 'T', 'F', 'S', 'S'][i]}
            </span>
          </div>
        );
      })}
    </div>
  );
}

function MechanicVisual() {
  const editions = [
    { label: 'Kindle', pages: '312p', pct: 92 },
    { label: 'Paperback', pages: '384p', pct: 96 },
    { label: 'Large print', pages: '564p', pct: 88 },
  ];
  return (
    <div className="w-full space-y-3">
      {editions.map((e) => (
        <div key={e.label}>
          <div className="mb-1 flex justify-between text-[11px] font-bold">
            <span className="text-ink">
              {e.label} <span className="tabular text-faint">{e.pages}</span>
            </span>
            <span className="tabular text-accent-ink">482</span>
          </div>
          <div className="h-3 overflow-hidden rounded-full bg-surface-2">
            <div className="h-full rounded-full bg-accent" style={{ width: `${e.pct}%` }} />
          </div>
        </div>
      ))}
      <div className="mt-2 flex items-center gap-2.5 rounded-xl bg-ink p-3">
        <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-accent text-lg font-black text-accent-fg">=</span>
        <div>
          <div className="text-[15px] font-black text-paper">
            <span className="tabular text-accent">1 verse</span> = 250 words
          </div>
          <div className="text-[11px] text-white/60">Same race, no matter the edition.</div>
        </div>
      </div>
    </div>
  );
}

function SocialVisual() {
  const friends = [
    { name: 'Lena', v: 184, pct: 100, you: false },
    { name: 'Dev', v: 156, pct: 85, you: false },
    { name: 'You', v: 92, pct: 50, you: true },
    { name: 'Sana', v: 68, pct: 37, you: false },
  ];
  return (
    <div className="w-full rounded-2xl border border-line bg-surface p-3.5 shadow-sm">
      <div className="mb-3 flex items-center justify-between">
        <span className="micro-label text-muted">THIS WEEK · FRIENDS</span>
        <span className="micro-label rounded bg-accent px-1.5 py-0.5 text-accent-fg">LIVE</span>
      </div>
      {friends.map((f, i) => (
        <div key={f.name} className={'flex items-center gap-2.5 rounded-lg px-1 py-1.5 ' + (f.you ? 'bg-accent-soft' : '')}>
          <span className={'tabular w-3 text-sm ' + (i === 0 ? 'text-accent-ink' : 'text-muted')}>{i + 1}</span>
          <Avatar name={f.name} size={26} />
          <div className="min-w-0 flex-1">
            <div className={'text-xs font-extrabold ' + (f.you ? 'text-accent-ink' : 'text-ink')}>{f.name}</div>
            <div className="mt-1 h-1 overflow-hidden rounded-full bg-line">
              <div className={'h-full ' + (i === 0 ? 'bg-accent' : f.you ? 'bg-accent-ink' : 'bg-muted')} style={{ width: `${f.pct}%` }} />
            </div>
          </div>
          <span className={'tabular text-sm ' + (f.you ? 'text-accent-ink' : 'text-ink')}>{f.v}</span>
        </div>
      ))}
    </div>
  );
}

/* ------------------------------------------------------------------- Books */

function BooksStep({ userId, onNext, onBack }: { userId?: string; onNext: () => void; onBack: () => void }) {
  const [query, setQuery] = useState('');
  const [debounced, setDebounced] = useState('');
  const [added, setAdded] = useState<Record<string, boolean>>({});
  const [busy, setBusy] = useState<string | null>(null);

  useEffect(() => {
    const t = setTimeout(() => setDebounced(query.trim()), 350);
    return () => clearTimeout(t);
  }, [query]);

  const reading = useQuery({
    queryKey: ['reading-books', userId],
    queryFn: () => getReadingBooks(userId!),
    enabled: !!userId,
  });
  const results = useQuery({
    queryKey: ['ol-search', debounced],
    queryFn: ({ signal }) => searchOpenLibrary(debounced, 12, signal),
    enabled: debounced.length >= 3,
  });

  const add = async (r: OpenLibraryResult) => {
    if (!userId) return;
    setBusy(r.openLibraryKey);
    const res = await addToLibrary({ userId, book: r, status: 'reading' });
    if (res) setAdded((m) => ({ ...m, [r.openLibraryKey]: true }));
    setBusy(null);
    reading.refetch();
  };

  const count = (reading.data?.length ?? 0) + Object.values(added).filter(Boolean).length;

  return (
    <div className="flex flex-1 flex-col">
      <h1 className="text-3xl font-black tracking-tight text-ink">What are you reading?</h1>
      <p className="mt-1 text-muted">Add at least one book to start tracking. Search by title or author.</p>

      <div className="mt-5">
        <TextField placeholder="Search books…" value={query} onChange={(e) => setQuery(e.target.value)} autoFocus />
      </div>

      <div className="mt-4 flex-1 space-y-2 overflow-y-auto">
        {debounced.length >= 3 &&
          (results.isLoading ? (
            <p className="text-sm text-muted">Searching…</p>
          ) : (
            results.data?.map((r) => {
              const isAdded = added[r.openLibraryKey];
              return (
                <div key={r.openLibraryKey} className="flex items-center gap-3 rounded-xl border border-line bg-surface p-2.5">
                  <div className="w-9 shrink-0">
                    <Cover url={coverUrl(r.coverId, 'S')} title={r.title} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm font-extrabold text-ink">{r.title}</div>
                    <div className="truncate text-sm text-muted">{r.author}</div>
                  </div>
                  <button
                    onClick={() => !isAdded && add(r)}
                    disabled={busy === r.openLibraryKey || isAdded}
                    className={
                      'shrink-0 rounded-full px-3.5 py-1.5 text-sm font-bold transition ' +
                      (isAdded ? 'bg-accent-soft text-accent-ink' : 'bg-ink text-paper hover:opacity-90')
                    }
                  >
                    {isAdded ? 'Added ✓' : busy === r.openLibraryKey ? '…' : 'Add'}
                  </button>
                </div>
              );
            })
          ))}

        {debounced.length < 3 && reading.data && reading.data.length > 0 ? (
          <div>
            <p className="micro-label mb-2 text-faint">ON YOUR SHELF</p>
            {reading.data.map((e) => (
              <div key={e.book_id} className="flex items-center gap-3 rounded-xl border border-line bg-surface p-2.5">
                <div className="w-9 shrink-0">
                  <Cover url={e.book.cover_url} title={e.book.title} />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm font-extrabold text-ink">{e.book.title}</div>
                  <div className="truncate text-sm text-muted">{e.book.author}</div>
                </div>
                <span className="micro-label text-accent-ink">READING</span>
              </div>
            ))}
          </div>
        ) : null}
      </div>

      <StepNav onBack={onBack} onNext={onNext} nextLabel={count > 0 ? 'Continue' : 'Skip for now'} />
    </div>
  );
}

/* ------------------------------------------------------------------ Follow */

function FollowStep({ userId, onNext, onBack }: { userId?: string; onNext: () => void; onBack: () => void }) {
  const recs = useQuery({
    queryKey: ['friend-recs', userId],
    queryFn: () => getFriendRecommendations(userId!, 20),
    enabled: !!userId,
  });
  const [following, setFollowing] = useState<Record<string, boolean>>({});

  const toggle = async (id: string) => {
    if (!userId) return;
    const next = !following[id];
    setFollowing((m) => ({ ...m, [id]: next }));
    const ok = next ? await followUser(userId, id) : await unfollowUser(userId, id);
    if (!ok) setFollowing((m) => ({ ...m, [id]: !next }));
  };

  const followedCount = Object.values(following).filter(Boolean).length;

  return (
    <div className="flex flex-1 flex-col">
      <h1 className="text-3xl font-black tracking-tight text-ink">Find your crew</h1>
      <p className="mt-1 text-muted">Follow a few readers to fill your feed and leaderboard.</p>

      <div className="mt-5 flex-1 space-y-2 overflow-y-auto">
        {recs.isLoading ? (
          <p className="text-sm text-muted">Finding readers…</p>
        ) : recs.data && recs.data.length > 0 ? (
          recs.data.map((u) => {
            const isFollowing = following[u.id];
            const name = u.display_name ?? u.username ?? 'Reader';
            return (
              <div key={u.id} className="flex items-center gap-3 rounded-xl border border-line bg-surface p-2.5">
                <Avatar uri={u.avatar_url} name={name} size={40} />
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm font-extrabold text-ink">{name}</div>
                  <div className="truncate text-sm text-muted">
                    {u.reason === 'mutual' && u.mutual_count ? `Followed by ${u.mutual_count} you follow` : u.username ? `@${u.username}` : ''}
                  </div>
                </div>
                <button
                  onClick={() => toggle(u.id)}
                  className={
                    'shrink-0 rounded-full px-4 py-1.5 text-sm font-bold transition ' +
                    (isFollowing ? 'border border-line bg-surface text-muted' : 'bg-ink text-paper hover:opacity-90')
                  }
                >
                  {isFollowing ? 'Following' : 'Follow'}
                </button>
              </div>
            );
          })
        ) : (
          <div className="rounded-xl border border-dashed border-line bg-surface p-8 text-center text-sm text-muted">
            No suggestions yet — you can find people from the Rankings tab anytime.
          </div>
        )}
      </div>

      <StepNav onBack={onBack} onNext={onNext} nextLabel={followedCount > 0 ? `Continue · following ${followedCount}` : 'Skip for now'} />
    </div>
  );
}

/* -------------------------------------------------------------------- Goal */

function GoalStep({
  userId,
  firstName,
  onFinish,
  onBack,
}: {
  userId?: string;
  firstName: string;
  onFinish: (goal: number) => void | Promise<void>;
  onBack: () => void;
}) {
  const year = new Date().getFullYear();
  const [target, setTarget] = useState(DEFAULT_GOAL);
  const [suggestion, setSuggestion] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!userId) return;
    let cancelled = false;
    void suggestGoalFromHistory(userId).then((s) => {
      if (cancelled || s == null) return;
      setSuggestion(s);
      setTarget(s);
    });
    return () => {
      cancelled = true;
    };
  }, [userId]);

  const submit = async (goal: number) => {
    setSaving(true);
    await onFinish(goal);
  };

  const presets = useMemo(() => GOAL_PRESETS, []);

  return (
    <div className="flex flex-1 flex-col">
      <p className="micro-label mb-2 text-accent-ink">WELCOME{firstName ? `, ${firstName.toUpperCase()}` : ''}</p>
      <h1 className="text-3xl font-black tracking-tight text-ink">Set your {year} reading goal</h1>
      <p className="mt-1 text-muted">How many verses do you want to read this year? Change it anytime.</p>

      <div className="mt-5 flex-1 space-y-3 overflow-y-auto">
        {presets.map((p) => {
          const active = target === p.value;
          return (
            <button
              key={p.value}
              onClick={() => setTarget(p.value)}
              className={
                'flex w-full items-center justify-between rounded-[14px] border-2 px-4 py-4 text-left transition ' +
                (active ? 'border-accent-ink bg-accent-soft' : 'border-line bg-surface hover:border-faint')
              }
            >
              <div>
                <div className="text-[15px] font-extrabold text-ink">{p.label}</div>
                <div className="mt-0.5 text-sm text-muted">{p.hint}</div>
              </div>
              {suggestion === p.value ? (
                <span className="micro-label rounded-full bg-accent px-2 py-1 text-accent-fg">SUGGESTED</span>
              ) : active ? (
                <span className="text-accent-ink">✓</span>
              ) : null}
            </button>
          );
        })}
      </div>

      <div className="mt-5 flex items-center gap-3 pb-2">
        <button onClick={onBack} disabled={saving} className="rounded-full border border-line px-5 py-3 text-sm font-bold text-muted transition hover:bg-surface-2 disabled:opacity-50">
          Back
        </button>
        <Button fullWidth loading={saving} onClick={() => submit(target)}>
          Start reading · {target.toLocaleString()} verses
        </Button>
      </div>
    </div>
  );
}

function StepNav({ onBack, onNext, nextLabel }: { onBack: () => void; onNext: () => void; nextLabel: string }) {
  return (
    <div className="mt-5 flex items-center gap-3 pb-2">
      <button onClick={onBack} className="rounded-full border border-line px-5 py-3 text-sm font-bold text-muted transition hover:bg-surface-2">
        Back
      </button>
      <button onClick={onNext} className="flex-1 rounded-full bg-accent px-6 py-3 text-[15px] font-extrabold text-accent-fg transition hover:brightness-105">
        {nextLabel}
      </button>
    </div>
  );
}
