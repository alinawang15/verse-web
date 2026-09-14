'use client';

import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { useAuth } from '@/lib/auth-context';
import { getFeed } from '@/lib/social';
import { FeedCard } from '@/components/FeedCard';

function SearchIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="11" cy="11" r="7" />
      <path d="m21 21-4.3-4.3" />
    </svg>
  );
}

export default function FeedPage() {
  const { user } = useAuth();

  const { data, isLoading, isError } = useQuery({
    queryKey: ['feed', user?.id],
    queryFn: () => getFeed(user!.id),
    enabled: !!user,
  });

  return (
    <div>
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-3xl font-black tracking-tight text-ink">Feed</h1>
        <Link
          href="/search"
          className="flex items-center gap-1.5 rounded-full border border-line bg-surface px-4 py-2 text-sm font-bold text-ink transition hover:bg-surface-2"
        >
          <SearchIcon />
          Find readers
        </Link>
      </div>

      {isLoading ? (
        <div className="mt-6 grid gap-3 lg:grid-cols-2">
          {[0, 1, 2, 3].map((i) => (
            <CardSkeleton key={i} />
          ))}
        </div>
      ) : isError ? (
        <p className="mt-6 text-sm text-down">Couldn&rsquo;t load your feed. Try again in a moment.</p>
      ) : !data || data.length === 0 ? (
        <div className="mt-6 max-w-2xl">
          <EmptyState />
        </div>
      ) : (
        <div className="mt-6 grid items-start gap-3 lg:grid-cols-2 2xl:grid-cols-3">
          {data.map((item) => (
            <FeedCard key={item.id} item={item} />
          ))}
        </div>
      )}
    </div>
  );
}

function EmptyState() {
  return (
    <div className="rounded-[14px] border border-dashed border-line bg-surface p-10 text-center">
      <p className="text-lg font-extrabold text-ink">Your feed is quiet</p>
      <p className="mx-auto mt-1 max-w-sm text-sm text-muted">
        Log your first reading session, or follow some friends to see what they&rsquo;re reading.
      </p>
      <div className="mt-5 flex justify-center gap-3">
        <Link
          href="/log"
          className="rounded-full bg-accent px-5 py-2.5 text-sm font-extrabold text-accent-fg transition hover:brightness-105"
        >
          Log a session
        </Link>
        <Link
          href="/search"
          className="rounded-full border border-line px-5 py-2.5 text-sm font-bold text-ink transition hover:bg-surface-2"
        >
          Find friends
        </Link>
      </div>
    </div>
  );
}

function CardSkeleton() {
  return (
    <div className="animate-pulse rounded-[14px] border border-line bg-surface p-4">
      <div className="flex items-center gap-3">
        <div className="h-10 w-10 rounded-full bg-surface-2" />
        <div className="flex-1 space-y-2">
          <div className="h-3 w-2/3 rounded bg-surface-2" />
          <div className="h-2 w-16 rounded bg-surface-2" />
        </div>
      </div>
      <div className="mt-3 flex gap-3">
        <div className="h-20 w-14 rounded-md bg-surface-2" />
        <div className="flex-1 space-y-2 pt-1">
          <div className="h-4 w-24 rounded bg-surface-2" />
          <div className="h-3 w-32 rounded bg-surface-2" />
        </div>
      </div>
    </div>
  );
}
