'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import type { FeedItem } from '@/lib/social';
import { giveProps, removeProps } from '@/lib/social';
import { getPrivateBookIds } from '@/lib/books';
import { useAuth } from '@/lib/auth-context';
import { formatVerses } from '@/lib/units';
import { timeAgo } from '@/lib/time';
import { Avatar } from './Avatar';
import { Cover } from './Cover';
import { StickerShareModal } from './StickerShareModal';

function ShareIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-[18px] w-[18px]" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8" />
      <path d="M16 6l-4-4-4 4M12 2v13" />
    </svg>
  );
}

function ClapIcon({ filled }: { filled: boolean }) {
  return (
    <svg viewBox="0 0 24 24" className="h-[18px] w-[18px]" fill={filled ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M12 2v6M5 5l2 4M19 5l-2 4" />
      <path d="M4 12a8 8 0 0 0 16 0" />
    </svg>
  );
}

function CommentIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-[18px] w-[18px]" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M21 11.5a8.38 8.38 0 0 1-8.5 8.5 8.5 8.5 0 0 1-3.8-.9L3 21l1.9-5.7a8.5 8.5 0 0 1-.9-3.8A8.38 8.38 0 0 1 12.5 3 8.38 8.38 0 0 1 21 11.5z" />
    </svg>
  );
}

function headline(item: FeedItem, name: string) {
  const m = item.metadata;
  switch (item.event_type) {
    case 'session':
      return (
        <>
          read <span className="font-bold text-ink">{m.pages_read ?? 0} pages</span> of{' '}
          <span className="font-bold text-ink">{m.book_title}</span>
        </>
      );
    case 'book_started':
      return (
        <>
          started reading <span className="font-bold text-ink">{m.book_title}</span>
        </>
      );
    case 'book_finished':
      return (
        <>
          finished <span className="font-bold text-ink">{m.book_title}</span> 🎉
        </>
      );
    case 'streak_milestone':
      return (
        <>
          hit a <span className="font-bold text-ink">{m.streak_days}-day streak</span> 🔥
        </>
      );
    default:
      return null;
  }
}

export function FeedCard({ item }: { item: FeedItem }) {
  const { user } = useAuth();
  const qc = useQueryClient();
  const [propped, setPropped] = useState(item.current_user_has_propped);
  const [count, setCount] = useState(item.props_count);
  const [error, setError] = useState<string | null>(null);
  const [sharing, setSharing] = useState(false);
  const m = item.metadata;
  const name = item.display_name ?? item.username ?? 'Reader';
  const showCover = item.event_type !== 'streak_milestone';
  // The share sheet opens a sticker pack, which the server only grants for
  // your own sessions.
  const canShareCard = item.event_type === 'session' && !!m.book_title && item.user_id === user?.id;

  // Only your own private-book activity reaches your feed (RLS hides it from
  // everyone else); flag it so you know it is not visible to friends.
  const privateIds = useQuery({
    queryKey: ['private-books', user?.id],
    queryFn: () => getPrivateBookIds(user!.id),
    enabled: !!user && item.user_id === user.id && !!item.book_id,
  });
  const isPrivate = !!item.book_id && item.user_id === user?.id && (privateIds.data?.has(item.book_id) ?? false);

  // Patch every cached feed/thread so the propped state survives navigation.
  const patchCaches = (isPropped: boolean) => {
    qc.setQueriesData<FeedItem[] | undefined>({ predicate: (q) => ['feed', 'profile-feed'].includes(q.queryKey[0] as string) }, (old) =>
      old?.map((it) => (it.id === item.id ? { ...it, current_user_has_propped: isPropped, props_count: it.props_count + (isPropped ? 1 : -1) } : it))
    );
    qc.setQueriesData<FeedItem | null | undefined>({ predicate: (q) => q.queryKey[0] === 'feed-event' }, (old) =>
      old && old.id === item.id ? { ...old, current_user_has_propped: isPropped, props_count: old.props_count + (isPropped ? 1 : -1) } : old
    );
  };

  const toggleProp = async () => {
    if (!user) return;
    setError(null);
    const next = !propped;
    setPropped(next);
    setCount((c) => c + (next ? 1 : -1));
    const res = next ? await giveProps(user.id, item.id) : await removeProps(user.id, item.id);
    if (res.ok) {
      patchCaches(next);
    } else {
      setPropped(!next);
      setCount((c) => c + (next ? -1 : 1));
      setError(res.message);
    }
  };

  return (
    <article className="min-w-0 rounded-[14px] border border-line bg-surface p-4">
      <div className="flex items-center gap-3">
        <Link href={`/user/${item.user_id}`} className="shrink-0">
          <Avatar uri={item.avatar_url} name={name} size={40} />
        </Link>
        <div className="min-w-0 flex-1 leading-tight">
          <div className="truncate text-sm text-muted">
            <Link href={`/user/${item.user_id}`} className="font-extrabold text-ink hover:underline">
              {name}
            </Link>{' '}
            {headline(item, name)}
          </div>
          <div className="micro-label mt-1 flex items-center gap-1.5 text-faint">
            <span>{timeAgo(item.created_at)}</span>
            {isPrivate ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-ink/10 px-1.5 py-0.5 text-ink/70">
                <svg viewBox="0 0 24 24" className="h-3 w-3" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                  <rect x="5" y="11" width="14" height="10" rx="2" />
                  <path d="M8 11V7a4 4 0 0 1 8 0v4" />
                </svg>
                Only you
              </span>
            ) : null}
          </div>
        </div>
      </div>

      {showCover && (m.book_title || m.book_cover_url) ? (
        <div className={'mt-3 flex gap-3' + (item.event_type === 'session' ? '' : ' items-center')}>
          <Link
            href={item.book_id ? `/book/${item.book_id}` : '#'}
            className={(item.event_type === 'session' ? 'w-14' : 'w-11') + ' shrink-0'}
          >
            <Cover url={m.book_cover_url} title={m.book_title} />
          </Link>
          <div className="min-w-0 flex-1">
            {item.event_type === 'session' ? (
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                <Stat label="VERSES" value={formatVerses(m.verses, { abbreviated: true })} />
                {m.duration_minutes ? <Stat label="TIME" value={`${m.duration_minutes}m`} /> : null}
                {m.book_progress_pct != null ? <Stat label="PROGRESS" value={`${m.book_progress_pct}%`} /> : null}
              </div>
            ) : (
              <div className="text-sm text-muted">{m.book_author}</div>
            )}
            {m.note ? (
              <p className="mt-2 text-sm leading-relaxed text-ink">&ldquo;{m.note}&rdquo;</p>
            ) : null}
            {item.reflection ? (
              <div className="mt-2 rounded-lg bg-surface-2 p-3">
                <p className="micro-label text-faint">{item.reflection.question_text}</p>
                <p className="mt-1 text-sm text-ink">{item.reflection.response_text}</p>
              </div>
            ) : null}
          </div>
        </div>
      ) : null}

      <div className="mt-3 flex items-center gap-5 border-t border-line-soft pt-3">
        <button
          onClick={toggleProp}
          className={
            'flex items-center gap-1.5 text-sm font-bold transition ' +
            (propped ? 'text-accent-ink' : 'text-muted hover:text-ink')
          }
        >
          <ClapIcon filled={propped} />
          {count > 0 ? <span className="tabular">{count}</span> : 'Props'}
        </button>
        <Link
          href={`/feed/${item.id}`}
          className="flex items-center gap-1.5 text-sm font-bold text-muted transition hover:text-ink"
        >
          <CommentIcon />
          {item.comments_count > 0 ? <span className="tabular">{item.comments_count}</span> : 'Comment'}
        </Link>
        {canShareCard ? (
          <button
            onClick={() => setSharing(true)}
            className="ml-auto flex items-center gap-1.5 text-sm font-bold text-muted transition hover:text-ink"
          >
            <ShareIcon />
            Share
          </button>
        ) : null}
      </div>
      {error ? <p className="mt-2 text-xs font-medium text-down">Couldn&rsquo;t save: {error}</p> : null}

      {sharing ? <StickerShareModal item={item} authorName={name} onClose={() => setSharing(false)} /> : null}
    </article>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <div className="tabular text-lg text-ink">{value}</div>
      <div className="micro-label text-faint">{label}</div>
    </div>
  );
}
