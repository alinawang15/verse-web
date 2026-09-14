'use client';

import { useQuery } from '@tanstack/react-query';
import { useAuth } from '@/lib/auth-context';
import { formatVerses } from '@/lib/units';
import {
  getUserStats,
  getWeeklyPages,
  getDailyPages,
  getPersonalRecords,
  startOfWeek,
  addDays,
  toDateString,
  type DailyPages,
} from '@/lib/stats';
import { getStreak } from '@/lib/streaks';
import { getAnnualGoalProgress } from '@/lib/goals';

async function loadStats(userId: string) {
  const thisMonday = startOfWeek(new Date());
  const nextMonday = addDays(thisMonday, 7);
  const lastMonday = addDays(thisMonday, -7);
  const trendStart = addDays(thisMonday, -7 * 9); // 10 weeks
  const heatStart = addDays(thisMonday, -7 * 14); // 15 weeks

  const [thisWeek, lastWeek, weekly, heat, records, streak, goal] = await Promise.all([
    getUserStats(userId, thisMonday, nextMonday),
    getUserStats(userId, lastMonday, thisMonday),
    getWeeklyPages(userId, trendStart, nextMonday),
    getDailyPages(userId, heatStart, nextMonday),
    getPersonalRecords(userId),
    getStreak(userId),
    getAnnualGoalProgress(userId),
  ]);
  return { thisWeek, lastWeek, weekly, heat, records, streak, goal };
}

export default function StatsPage() {
  const { user } = useAuth();
  const { data, isLoading } = useQuery({
    queryKey: ['stats', user?.id],
    queryFn: () => loadStats(user!.id),
    enabled: !!user,
  });

  return (
    <div>
      <h1 className="text-3xl font-black tracking-tight text-ink">Stats</h1>

      {isLoading || !data ? (
        <div className="mt-6 space-y-3">
          <div className="h-40 animate-pulse rounded-[14px] bg-surface-2" />
          <div className="h-32 animate-pulse rounded-[14px] bg-surface-2" />
        </div>
      ) : (
        <div className="mt-6 space-y-4">
          <WeekHero thisWeek={data.thisWeek} lastWeek={data.lastWeek} streak={data.streak.current_streak} />
          <div className="grid gap-4 md:grid-cols-2">
            {data.goal ? <GoalRing goal={data.goal} /> : <NoGoal />}
            <Records records={data.records} />
          </div>
          <WeeklyTrend weekly={data.weekly} />
          <HeatmapCard daily={data.heat} />
        </div>
      )}
    </div>
  );
}

function WeekHero({
  thisWeek,
  lastWeek,
  streak,
}: {
  thisWeek: { total_verses: number; total_pages: number; total_minutes: number; session_count: number };
  lastWeek: { total_verses: number };
  streak: number;
}) {
  const delta = thisWeek.total_verses - lastWeek.total_verses;
  return (
    <div className="rounded-[14px] border border-line bg-surface p-5">
      <div className="flex items-start justify-between">
        <div>
          <p className="micro-label text-faint">VERSES THIS WEEK</p>
          <div className="tabular mt-1 text-6xl text-ink" style={{ letterSpacing: '-0.04em' }}>
            {formatVerses(thisWeek.total_verses, { abbreviated: true }).replace(' v', '')}
          </div>
          {lastWeek.total_verses > 0 ? (
            <p className={'mt-1 text-sm font-bold ' + (delta >= 0 ? 'text-up' : 'text-down')}>
              {delta >= 0 ? '▲' : '▼'} {formatVerses(Math.abs(delta), { abbreviated: true })} vs last week
            </p>
          ) : null}
        </div>
        <div className="flex items-center gap-1.5 rounded-full bg-surface-2 px-3 py-1.5">
          <span>🔥</span>
          <span className="tabular text-lg text-ink">{streak}</span>
        </div>
      </div>
      <div className="mt-5 grid grid-cols-3 gap-3 border-t border-line-soft pt-4">
        <MiniStat label="PAGES" value={thisWeek.total_pages.toLocaleString()} />
        <MiniStat label="MINUTES" value={thisWeek.total_minutes.toLocaleString()} />
        <MiniStat label="SESSIONS" value={String(thisWeek.session_count)} />
      </div>
    </div>
  );
}

function MiniStat({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <div className="tabular text-xl text-ink">{value}</div>
      <div className="micro-label mt-1 text-faint">{label}</div>
    </div>
  );
}

function GoalRing({
  goal,
}: {
  goal: {
    year: number;
    target_value: number;
    current_verses: number;
    percentage: number;
    pace_status: string;
    needed_per_day: number;
  };
}) {
  const pct = Math.max(0, Math.min(100, goal.percentage));
  const r = 52;
  const c = 2 * Math.PI * r;
  const dash = (pct / 100) * c;
  const onTrack = goal.pace_status === 'ahead' || goal.pace_status === 'on_track';

  return (
    <div className="flex items-center gap-5 rounded-[14px] border border-line bg-surface p-5">
      <div className="relative h-32 w-32 shrink-0">
        <svg viewBox="0 0 120 120" className="h-full w-full -rotate-90">
          <circle cx="60" cy="60" r={r} fill="none" stroke="var(--color-surface-2)" strokeWidth="12" />
          <circle
            cx="60"
            cy="60"
            r={r}
            fill="none"
            stroke="var(--color-accent-ink)"
            strokeWidth="12"
            strokeLinecap="round"
            strokeDasharray={`${dash} ${c}`}
          />
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <span className="tabular text-2xl text-ink">{Math.round(pct)}%</span>
        </div>
      </div>
      <div className="min-w-0">
        <p className="micro-label text-faint">{goal.year} GOAL</p>
        <p className="mt-1 text-lg font-extrabold text-ink">
          {formatVerses(goal.current_verses, { abbreviated: true })}
          <span className="text-faint"> / {goal.target_value.toLocaleString()}</span>
        </p>
        <p className={'mt-1 text-sm font-bold ' + (onTrack ? 'text-up' : 'text-warn')}>
          {onTrack ? 'On track' : 'Behind pace'}
          {goal.needed_per_day > 0 ? ` · ${Math.round(goal.needed_per_day)} verses/day to finish` : ''}
        </p>
      </div>
    </div>
  );
}

function NoGoal() {
  return (
    <div className="rounded-[14px] border border-dashed border-line bg-surface p-5 text-center text-sm text-muted">
      No annual goal set yet.
    </div>
  );
}

function WeeklyTrend({ weekly }: { weekly: Array<{ week_start: string; verses: number }> }) {
  // Build a fixed 10-week axis so a single week of data doesn't stretch into
  // one giant bar. Map the RPC's weeks (keyed by Monday) onto it.
  const byWeek = new Map(weekly.map((w) => [w.week_start, w.verses]));
  const thisMonday = startOfWeek(new Date());
  const cols = Array.from({ length: 10 }, (_, i) => {
    const start = toDateString(addDays(thisMonday, -7 * (9 - i)));
    return { start, verses: byWeek.get(start) ?? 0 };
  });
  const max = Math.max(1, ...cols.map((c) => c.verses));
  const hasAny = cols.some((c) => c.verses > 0);

  return (
    <div className="rounded-[14px] border border-line bg-surface p-5">
      <p className="micro-label text-faint">WEEKLY VERSES · LAST 10 WEEKS</p>
      {!hasAny ? (
        <p className="mt-3 text-sm text-muted">Log sessions to see your trend.</p>
      ) : (
        <div className="mt-4 flex h-32 items-end gap-2">
          {cols.map((c, i) => {
            const isLast = i === cols.length - 1;
            const h = c.verses > 0 ? (c.verses / max) * 100 : 0;
            return (
              <div key={c.start} className="flex h-full flex-1 flex-col justify-end">
                <div
                  className={'w-full rounded-t transition-all ' + (isLast ? 'bg-accent' : 'bg-ink/75')}
                  style={{ height: `${Math.max(c.verses > 0 ? 4 : 2, h)}%` }}
                  title={`${formatVerses(c.verses)} · week of ${c.start}`}
                />
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

function HeatmapCard({ daily }: { daily: DailyPages[] }) {
  // Build a map of day → verses, then render weeks (columns) × 7 days (rows).
  const byDay = new Map<string, number>();
  for (const d of daily) byDay.set(d.day, d.verses);
  const max = Math.max(1, ...daily.map((d) => d.verses));

  const today = new Date();
  const end = startOfWeek(addDays(today, 7)); // next Monday
  const weeks = 15;
  const cols: string[][] = [];
  for (let w = weeks - 1; w >= 0; w--) {
    const weekStart = addDays(end, -7 * (w + 1));
    const col: string[] = [];
    for (let d = 0; d < 7; d++) col.push(toDateString(addDays(weekStart, d)));
    cols.push(col);
  }

  const shade = (v: number) => {
    if (v <= 0) return 'var(--color-surface-2)';
    const t = Math.min(1, v / max);
    // interpolate opacity of the lime accent over a light base
    return `color-mix(in oklch, var(--color-accent) ${20 + t * 80}%, var(--color-surface))`;
  };

  return (
    <div className="rounded-[14px] border border-line bg-surface p-5">
      <div className="flex items-center justify-between">
        <p className="micro-label text-faint">ACTIVITY · LAST 15 WEEKS</p>
        <div className="flex items-center gap-1.5">
          <span className="micro-label text-faint">LESS</span>
          <span className="h-2.5 w-2.5 rounded-sm" style={{ backgroundColor: shade(0) }} />
          <span className="h-2.5 w-2.5 rounded-sm" style={{ backgroundColor: shade(max * 0.5) }} />
          <span className="h-2.5 w-2.5 rounded-sm" style={{ backgroundColor: shade(max) }} />
          <span className="micro-label text-faint">MORE</span>
        </div>
      </div>
      <div className="mt-4 flex gap-1.5">
        {cols.map((col, i) => (
          <div key={i} className="flex flex-1 flex-col gap-1.5">
            {col.map((day) => (
              <div
                key={day}
                className="aspect-square w-full rounded-[3px]"
                style={{ backgroundColor: shade(byDay.get(day) ?? 0) }}
                title={`${day}: ${formatVerses(byDay.get(day) ?? 0)}`}
              />
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}

function Records({
  records,
}: {
  records: {
    max_verses_session: number;
    longest_duration_min: number;
    fastest_verses_per_hour: number | null;
    max_verses_week: number;
    longest_streak_days: number;
  };
}) {
  const items = [
    { label: 'BEST SESSION', value: formatVerses(records.max_verses_session, { abbreviated: true }) },
    { label: 'BEST WEEK', value: formatVerses(records.max_verses_week, { abbreviated: true }) },
    { label: 'LONGEST SIT', value: `${records.longest_duration_min}m` },
    { label: 'LONGEST STREAK', value: `${records.longest_streak_days}d` },
  ];
  return (
    <div className="rounded-[14px] border border-line bg-surface p-5">
      <p className="micro-label text-faint">PERSONAL RECORDS</p>
      <div className="mt-4 grid grid-cols-2 gap-4 sm:grid-cols-4">
        {items.map((it) => (
          <div key={it.label}>
            <div className="tabular text-2xl text-ink">{it.value}</div>
            <div className="micro-label mt-1 text-faint">{it.label}</div>
          </div>
        ))}
      </div>
    </div>
  );
}
