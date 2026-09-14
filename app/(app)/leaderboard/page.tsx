'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { useAuth } from '@/lib/auth-context';
import { getLeaderboard } from '@/lib/profile';
import { formatVerses } from '@/lib/units';
import { Avatar } from '@/components/Avatar';

const RANGES = [
  { key: 7, label: 'This week' },
  { key: 30, label: 'This month' },
  { key: 365, label: 'This year' },
] as const;

const MEDAL = ['🥇', '🥈', '🥉'];

export default function LeaderboardPage() {
  const { user } = useAuth();
  const [days, setDays] = useState<number>(7);

  const { data, isLoading } = useQuery({
    queryKey: ['leaderboard', user?.id, days],
    queryFn: () => getLeaderboard(user!.id, days, 50),
    enabled: !!user,
  });

  return (
    <div className="mx-auto max-w-3xl">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <h1 className="text-3xl font-black tracking-tight text-ink">Rankings</h1>
          <Link href="/search" className="rounded-full border border-line px-3 py-1.5 text-sm font-bold text-ink transition hover:bg-surface-2">
            + Find readers
          </Link>
        </div>
        <div className="flex rounded-full border border-line bg-surface p-1 text-sm font-bold">
          {RANGES.map((r) => (
            <button
              key={r.key}
              onClick={() => setDays(r.key)}
              className={'rounded-full px-3 py-1.5 transition ' + (days === r.key ? 'bg-ink text-paper' : 'text-muted')}
            >
              {r.label}
            </button>
          ))}
        </div>
      </div>

      <div className="mt-6 space-y-2">
        {isLoading ? (
          [0, 1, 2, 3].map((i) => <div key={i} className="h-16 animate-pulse rounded-xl bg-surface-2" />)
        ) : !data || data.length === 0 ? (
          <div className="rounded-[14px] border border-dashed border-line bg-surface p-10 text-center">
            <p className="text-lg font-extrabold text-ink">No one on the board yet</p>
            <p className="mt-1 text-sm text-muted">Follow some readers and log sessions, and rankings fill in as you go.</p>
          </div>
        ) : (
          data.map((row) => {
            const isMe = row.id === user?.id;
            const name = row.display_name ?? row.username ?? 'Reader';
            return (
              <div
                key={row.id}
                className={
                  'flex items-center gap-3 rounded-[14px] border p-3 ' +
                  (isMe ? 'border-accent-ink bg-accent-soft' : 'border-line bg-surface')
                }
              >
                <div className="w-8 text-center">
                  {row.rank <= 3 ? (
                    <span className="text-xl">{MEDAL[row.rank - 1]}</span>
                  ) : (
                    <span className="tabular text-lg text-muted">{row.rank}</span>
                  )}
                </div>
                <Avatar uri={row.avatar_url} name={name} size={40} />
                <div className="min-w-0 flex-1">
                  <div className={'truncate text-sm font-extrabold ' + (isMe ? 'text-accent-ink' : 'text-ink')}>
                    {name}
                    {isMe ? ' · you' : ''}
                  </div>
                  <div className="truncate text-xs text-muted">{row.sessions} sessions</div>
                </div>
                <div className="shrink-0 text-right">
                  <div className="tabular text-lg text-ink">{formatVerses(row.verses, { abbreviated: true }).replace(' v', '')}</div>
                  <div className="micro-label text-faint">VERSES</div>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
