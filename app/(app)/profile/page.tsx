'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { useAuth } from '@/lib/auth-context';
import { getLifetimeStats, computeBadges, type Badge } from '@/lib/profile';
import { getFollowCounts } from '@/lib/social';
import { getLibrary, getPrivateBookIds } from '@/lib/books';
import { getStickerCounts } from '@/lib/sticker-store';
import { formatVerses } from '@/lib/units';
import { Avatar } from '@/components/Avatar';
import { Cover } from '@/components/Cover';
import { StickerAlbum } from '@/components/StickerAlbum';

const BADGE_EMOJI: Record<Badge['icon'], string> = {
  flash: '⚡',
  library: '📚',
  trophy: '🏆',
  flame: '🔥',
  'trending-up': '📈',
  star: '⭐',
  ribbon: '🎗️',
  rocket: '🚀',
};

export default function ProfilePage() {
  const { user, profile, signOut } = useAuth();
  const router = useRouter();

  const stats = useQuery({ queryKey: ['lifetime', user?.id], queryFn: () => getLifetimeStats(user!.id), enabled: !!user });
  const counts = useQuery({ queryKey: ['follow-counts', user?.id], queryFn: () => getFollowCounts(user!.id), enabled: !!user });
  const library = useQuery({ queryKey: ['library', user?.id], queryFn: () => getLibrary(user!.id), enabled: !!user });
  const stickers = useQuery({ queryKey: ['stickers', user?.id], queryFn: () => getStickerCounts(user!.id), enabled: !!user });
  const privateIds = useQuery({ queryKey: ['private-books', user?.id], queryFn: () => getPrivateBookIds(user!.id), enabled: !!user });

  const name = profile?.display_name ?? profile?.username ?? 'Reader';
  const s = stats.data;
  const booksFinished = library.data?.filter((e) => e.status === 'finished').length ?? s?.books_finished ?? 0;
  const badges = s ? computeBadges(s, booksFinished) : [];
  const reading = library.data?.filter((e) => e.status === 'reading') ?? [];
  const finished = library.data?.filter((e) => e.status === 'finished') ?? [];

  return (
    <div>
      {/* Header */}
      <div className="flex items-start gap-4">
        <Avatar uri={profile?.avatar_url} name={name} size={72} />
        <div className="min-w-0 flex-1">
          <h1 className="text-2xl font-black tracking-tight text-ink">{name}</h1>
          {profile?.username ? <p className="text-sm text-muted">@{profile.username}</p> : null}
          <div className="mt-2 flex gap-4 text-sm">
            <span>
              <span className="tabular font-bold text-ink">{counts.data?.followers ?? 0}</span>{' '}
              <span className="text-muted">followers</span>
            </span>
            <span>
              <span className="tabular font-bold text-ink">{counts.data?.following ?? 0}</span>{' '}
              <span className="text-muted">following</span>
            </span>
          </div>
        </div>
      </div>
      {profile?.bio ? <p className="mt-3 text-sm leading-relaxed text-ink">{profile.bio}</p> : null}

      <div className="mt-4 flex flex-wrap gap-2">
        <Link href="/profile/edit" className="rounded-full border border-line px-4 py-2 text-sm font-bold text-ink transition hover:bg-surface-2">
          Edit profile
        </Link>
        <Link href="/stats" className="rounded-full border border-line px-4 py-2 text-sm font-bold text-ink transition hover:bg-surface-2 md:hidden">
          Stats
        </Link>
        <Link href="/import" className="rounded-full border border-line px-4 py-2 text-sm font-bold text-ink transition hover:bg-surface-2">
          Import from Goodreads
        </Link>
        <button
          onClick={async () => {
            await signOut();
            router.replace('/login');
          }}
          className="rounded-full border border-line px-4 py-2 text-sm font-bold text-muted transition hover:text-down"
        >
          Sign out
        </button>
      </div>

      {/* Lifetime stats */}
      <div className="mt-6 grid grid-cols-4 gap-3 rounded-[14px] border border-line bg-surface p-4">
        <ProfileStat label="VERSES" value={s ? formatVerses(s.total_verses, { abbreviated: true }).replace(' v', '') : '-'} />
        <ProfileStat label="BOOKS" value={String(booksFinished)} />
        <ProfileStat label="STREAK" value={s ? `${s.current_streak}` : '-'} />
        <ProfileStat label="SESSIONS" value={s ? String(s.total_sessions) : '-'} />
      </div>

      {/* Reading now */}
      {reading.length > 0 ? (
        <section className="mt-8">
          <h2 className="text-lg font-extrabold text-ink">Reading now</h2>
          <div className="mt-3 flex gap-3 overflow-x-auto pb-2">
            {reading.map((e) => (
              <Link key={e.book_id} href={`/book/${e.book_id}`} className="relative w-16 shrink-0">
                <Cover url={e.book.cover_url} title={e.book.title} />
                {privateIds.data?.has(e.book_id) ? <LockBadge /> : null}
              </Link>
            ))}
          </div>
        </section>
      ) : null}

      {/* Sticker collection */}
      <section className="mt-8">
        <h2 className="text-lg font-extrabold text-ink">Sticker collection</h2>
        <p className="mt-0.5 text-sm text-muted">Pulled from a pack each time you share a session. Collect all 16.</p>
        <div className="mt-3">
          <StickerAlbum counts={stickers.data ?? {}} />
        </div>
      </section>

      {/* Badges */}
      <section className="mt-8">
        <h2 className="text-lg font-extrabold text-ink">Badges</h2>
        <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3">
          {badges.map((b) => (
            <div
              key={b.id}
              className={'rounded-[14px] border p-3 ' + (b.earned ? 'border-accent-ink bg-accent-soft' : 'border-line bg-surface opacity-60')}
            >
              <div className="text-2xl">{BADGE_EMOJI[b.icon]}</div>
              <div className="mt-1 text-sm font-extrabold text-ink">{b.label}</div>
              <div className="text-xs text-muted">{b.description}</div>
              {!b.earned && b.threshold ? (
                <div className="tabular mt-1 text-xs text-faint">
                  {(b.current ?? 0).toLocaleString()} / {b.threshold.toLocaleString()}
                </div>
              ) : null}
            </div>
          ))}
        </div>
      </section>

      {/* Finished */}
      {finished.length > 0 ? (
        <section className="mt-8">
          <h2 className="text-lg font-extrabold text-ink">Finished · {finished.length}</h2>
          <div className="mt-3 flex gap-3 overflow-x-auto pb-2">
            {finished.map((e) => (
              <Link key={e.book_id} href={`/book/${e.book_id}`} className="relative w-16 shrink-0">
                <Cover url={e.book.cover_url} title={e.book.title} />
                {privateIds.data?.has(e.book_id) ? <LockBadge /> : null}
              </Link>
            ))}
          </div>
        </section>
      ) : null}
    </div>
  );
}

function LockBadge() {
  return (
    <span
      className="absolute right-1 top-1 flex h-5 w-5 items-center justify-center rounded-full bg-ink text-paper"
      title="Private"
      aria-label="Private"
    >
      <svg viewBox="0 0 24 24" className="h-3 w-3" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
        <rect x="5" y="11" width="14" height="10" rx="2" />
        <path d="M8 11V7a4 4 0 0 1 8 0v4" />
      </svg>
    </span>
  );
}

function ProfileStat({ label, value }: { label: string; value: string }) {
  return (
    <div className="text-center">
      <div className="tabular text-xl text-ink">{value}</div>
      <div className="micro-label mt-1 text-faint">{label}</div>
    </div>
  );
}
