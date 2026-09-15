'use client';

import Link from 'next/link';
import { useEffect } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/lib/auth-context';
import { getPublicUser, getFollowCounts, isFollowing, followUser, unfollowUser, getUserProfileFeed } from '@/lib/social';
import { getLifetimeStats } from '@/lib/profile';
import { getStickerCounts } from '@/lib/sticker-store';
import { formatVerses } from '@/lib/units';
import { Avatar } from '@/components/Avatar';
import { FeedCard } from '@/components/FeedCard';
import { StickerAlbum } from '@/components/StickerAlbum';

export default function UserProfilePage() {
  const params = useParams<{ id: string }>();
  const id = params.id;
  const router = useRouter();
  const qc = useQueryClient();
  const { user } = useAuth();

  // Own profile → canonical page.
  useEffect(() => {
    if (user && id === user.id) router.replace('/profile');
  }, [user, id, router]);

  const pub = useQuery({ queryKey: ['public-user', id], queryFn: () => getPublicUser(id), enabled: !!id });
  const stats = useQuery({ queryKey: ['lifetime', id], queryFn: () => getLifetimeStats(id), enabled: !!id });
  const counts = useQuery({ queryKey: ['follow-counts', id], queryFn: () => getFollowCounts(id), enabled: !!id });
  const following = useQuery({
    queryKey: ['is-following', user?.id, id],
    queryFn: () => isFollowing(user!.id, id),
    enabled: !!user && !!id && user.id !== id,
  });
  const feed = useQuery({
    queryKey: ['profile-feed', id, user?.id],
    queryFn: () => getUserProfileFeed(id, user!.id),
    enabled: !!user && !!id,
  });
  const stickers = useQuery({ queryKey: ['stickers', id], queryFn: () => getStickerCounts(id), enabled: !!id });

  const toggleFollow = async () => {
    if (!user) return;
    const next = !following.data;
    qc.setQueryData(['is-following', user.id, id], next);
    const ok = next ? await followUser(user.id, id) : await unfollowUser(user.id, id);
    if (!ok) qc.setQueryData(['is-following', user.id, id], !next);
    qc.invalidateQueries({ queryKey: ['follow-counts', id] });
  };

  if (pub.isLoading) return <div className="h-40 animate-pulse rounded-[14px] bg-surface-2" />;
  if (!pub.data) return <p className="text-muted">User not found.</p>;

  const u = pub.data;
  const name = u.display_name ?? u.username ?? 'Reader';
  const s = stats.data;
  const isMe = user?.id === id;

  return (
    <div className="mx-auto max-w-2xl">
      <Link href="/leaderboard" className="text-sm font-bold text-muted hover:text-ink">
        ← Back
      </Link>

      <div className="mt-4 flex items-start gap-4">
        <Avatar uri={u.avatar_url} name={name} size={72} />
        <div className="min-w-0 flex-1">
          <h1 className="text-2xl font-black tracking-tight text-ink">{name}</h1>
          {u.username ? <p className="text-sm text-muted">@{u.username}</p> : null}
          <div className="mt-2 flex gap-4 text-sm">
            <span><span className="tabular font-bold text-ink">{counts.data?.followers ?? 0}</span> <span className="text-muted">followers</span></span>
            <span><span className="tabular font-bold text-ink">{counts.data?.following ?? 0}</span> <span className="text-muted">following</span></span>
          </div>
        </div>
        {!isMe ? (
          <button
            onClick={toggleFollow}
            className={
              'shrink-0 rounded-full px-5 py-2 text-sm font-bold transition ' +
              (following.data ? 'border border-line bg-surface text-muted' : 'bg-ink text-paper hover:opacity-90')
            }
          >
            {following.data ? 'Following' : 'Follow'}
          </button>
        ) : null}
      </div>
      {u.bio ? <p className="mt-3 text-sm leading-relaxed text-ink">{u.bio}</p> : null}

      <div className="mt-6 grid grid-cols-4 gap-3 rounded-[14px] border border-line bg-surface p-4">
        <Stat label="VERSES" value={s ? formatVerses(s.total_verses, { abbreviated: true }).replace(' v', '') : '-'} />
        <Stat label="BOOKS" value={s ? String(s.books_finished) : '-'} />
        <Stat label="STREAK" value={s ? String(s.current_streak) : '-'} />
        <Stat label="SESSIONS" value={s ? String(s.total_sessions) : '-'} />
      </div>

      <section className="mt-8">
        <h2 className="text-lg font-extrabold text-ink">Sticker collection</h2>
        <div className="mt-3">
          <StickerAlbum counts={stickers.data ?? {}} />
        </div>
      </section>

      <h2 className="mt-8 text-lg font-extrabold text-ink">Activity</h2>
      <div className="mt-3 space-y-3">
        {feed.isLoading ? (
          <div className="h-32 animate-pulse rounded-[14px] bg-surface-2" />
        ) : feed.data && feed.data.length > 0 ? (
          feed.data.map((item) => <FeedCard key={item.id} item={item} />)
        ) : (
          <p className="rounded-xl border border-dashed border-line bg-surface p-6 text-center text-sm text-muted">
            No public activity yet.
          </p>
        )}
      </div>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="text-center">
      <div className="tabular text-xl text-ink">{value}</div>
      <div className="micro-label mt-1 text-faint">{label}</div>
    </div>
  );
}
