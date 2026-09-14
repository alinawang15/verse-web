'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/lib/auth-context';
import { getFeedEvent, getComments, addComment } from '@/lib/social';
import { timeAgo } from '@/lib/time';
import { FeedCard } from '@/components/FeedCard';
import { Avatar } from '@/components/Avatar';
import { Button } from '@/components/ui/Button';

export default function ThreadPage() {
  const params = useParams<{ id: string }>();
  const eventId = params.id;
  const { user } = useAuth();
  const qc = useQueryClient();
  const [body, setBody] = useState('');
  const [posting, setPosting] = useState(false);

  const event = useQuery({
    queryKey: ['feed-event', eventId, user?.id],
    queryFn: () => getFeedEvent(eventId, user!.id),
    enabled: !!user && !!eventId,
  });
  const comments = useQuery({
    queryKey: ['comments', eventId],
    queryFn: () => getComments(eventId),
    enabled: !!eventId,
  });

  const post = async () => {
    if (!user || !body.trim()) return;
    setPosting(true);
    const res = await addComment(user.id, eventId, body);
    setPosting(false);
    if (res) {
      setBody('');
      qc.invalidateQueries({ queryKey: ['comments', eventId] });
    }
  };

  return (
    <div className="mx-auto max-w-xl">
      <Link href="/feed" className="text-sm font-bold text-muted hover:text-ink">
        ← Feed
      </Link>

      <div className="mt-4">
        {event.isLoading ? (
          <div className="h-40 animate-pulse rounded-[14px] bg-surface-2" />
        ) : event.data ? (
          <FeedCard item={event.data} />
        ) : (
          <p className="text-muted">This post isn&rsquo;t available.</p>
        )}
      </div>

      <h2 className="mt-6 text-lg font-extrabold text-ink">Comments</h2>

      {/* Composer */}
      <div className="mt-3 flex gap-2">
        <input
          value={body}
          onChange={(e) => setBody(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && post()}
          placeholder="Add a comment…"
          className="flex-1 rounded-full border border-line bg-surface px-4 py-2.5 text-[15px] text-ink placeholder:text-faint outline-none focus:border-accent-ink focus:ring-2 focus:ring-accent-soft"
        />
        <Button onClick={post} loading={posting} disabled={!body.trim()}>
          Post
        </Button>
      </div>

      <div className="mt-4 space-y-3">
        {comments.data && comments.data.length > 0 ? (
          comments.data.map((c) => {
            const name = c.author?.display_name ?? c.author?.username ?? 'Reader';
            return (
              <div key={c.id} className="flex gap-3">
                <Avatar uri={c.author?.avatar_url} name={name} size={32} />
                <div className="min-w-0 flex-1">
                  <div className="rounded-2xl rounded-tl-sm bg-surface px-3.5 py-2">
                    <span className="text-sm font-extrabold text-ink">{name}</span>
                    <p className="text-sm text-ink">{c.body}</p>
                  </div>
                  <div className="micro-label mt-1 pl-1 text-faint">{timeAgo(c.created_at)}</div>
                </div>
              </div>
            );
          })
        ) : (
          <p className="py-4 text-center text-sm text-muted">No comments yet — be the first.</p>
        )}
      </div>
    </div>
  );
}
