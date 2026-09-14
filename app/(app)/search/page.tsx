'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/lib/auth-context';
import { searchUsers, followUser, unfollowUser } from '@/lib/social';
import { getFriendRecommendations } from '@/lib/profile';
import { TextField } from '@/components/ui/Field';
import { Avatar } from '@/components/Avatar';

export default function SearchPage() {
  const { user } = useAuth();
  const qc = useQueryClient();
  const [query, setQuery] = useState('');
  const [debounced, setDebounced] = useState('');
  const [followed, setFollowed] = useState<Record<string, boolean>>({});

  useEffect(() => {
    const t = setTimeout(() => setDebounced(query.trim()), 300);
    return () => clearTimeout(t);
  }, [query]);

  const results = useQuery({
    queryKey: ['user-search', debounced],
    queryFn: () => searchUsers(debounced, 20),
    enabled: debounced.length >= 1,
  });
  const recs = useQuery({
    queryKey: ['friend-recs', user?.id],
    queryFn: () => getFriendRecommendations(user!.id, 20),
    enabled: !!user && debounced.length < 1,
  });

  const toggle = async (id: string) => {
    if (!user) return;
    const next = !followed[id];
    setFollowed((m) => ({ ...m, [id]: next }));
    const ok = next ? await followUser(user.id, id) : await unfollowUser(user.id, id);
    if (!ok) setFollowed((m) => ({ ...m, [id]: !next }));
    qc.invalidateQueries({ queryKey: ['leaderboard'] });
  };

  const list =
    debounced.length >= 1
      ? (results.data ?? []).filter((u) => u.id !== user?.id)
      : (recs.data ?? []).filter((u) => u.id !== user?.id);

  return (
    <div className="mx-auto max-w-2xl">
      <h1 className="text-3xl font-black tracking-tight text-ink">Find readers</h1>
      <p className="mt-1 text-muted">Follow friends to fill your feed and race the leaderboard.</p>

      <div className="mt-5">
        <TextField placeholder="Search by name or username…" value={query} onChange={(e) => setQuery(e.target.value)} autoFocus />
      </div>

      {debounced.length < 1 ? <p className="micro-label mt-6 text-faint">SUGGESTED</p> : null}

      <div className="mt-3 space-y-2">
        {(results.isLoading || recs.isLoading) && list.length === 0 ? (
          <p className="text-sm text-muted">Searching…</p>
        ) : list.length > 0 ? (
          list.map((u) => {
            const name = u.display_name ?? u.username ?? 'Reader';
            const isFollowing = followed[u.id];
            return (
              <div key={u.id} className="flex items-center gap-3 rounded-xl border border-line bg-surface p-2.5">
                <Link href={`/user/${u.id}`}>
                  <Avatar uri={u.avatar_url} name={name} size={40} />
                </Link>
                <Link href={`/user/${u.id}`} className="min-w-0 flex-1">
                  <div className="truncate text-sm font-extrabold text-ink">{name}</div>
                  {u.username ? <div className="truncate text-sm text-muted">@{u.username}</div> : null}
                </Link>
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
          <p className="py-6 text-center text-sm text-muted">
            {debounced.length >= 1 ? 'No readers match that search.' : 'No suggestions yet.'}
          </p>
        )}
      </div>
    </div>
  );
}
