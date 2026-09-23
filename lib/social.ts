import { supabase } from './supabase';
import { getReflectionsBySessionIds } from './reflections';

export type FeedEventType = 'session' | 'book_finished' | 'book_started' | 'streak_milestone';

export type FeedEventMetadata = {
  // Session fields
  pages_read?: number | null;
  duration_minutes?: number | null;
  listening_minutes?: number | null;
  pages_per_hour?: number | null;
  verses?: number | null;
  verses_per_hour?: number | null;
  start_page?: number | null;
  end_page?: number | null;
  format?: string | null;
  note?: string | null;
  rating?: number | null;
  is_live?: boolean;
  is_estimated?: boolean;
  is_completion?: boolean;
  // Book fields (session / started / finished)
  book_title?: string;
  book_author?: string;
  book_cover_url?: string | null;
  book_total_pages?: number | null;
  book_progress_pct?: number | null;
  // Streak milestone
  streak_days?: number;
};

export type FeedItem = {
  id: string;
  user_id: string;
  username: string | null;
  display_name: string | null;
  avatar_url: string | null;
  event_type: FeedEventType;
  session_id: string | null;
  book_id: string | null;
  metadata: FeedEventMetadata;
  props_count: number;
  comments_count: number;
  created_at: string;
  current_user_has_propped: boolean;
  reflection?: { question_text: string; response_text: string } | null;
};

export type PublicUser = {
  id: string;
  username: string | null;
  display_name: string | null;
  avatar_url: string | null;
  bio: string | null;
};

export type FollowCounts = {
  followers: number;
  following: number;
};

export type Comment = {
  id: string;
  feed_event_id: string;
  user_id: string;
  body: string;
  created_at: string;
  author: {
    username: string | null;
    display_name: string | null;
    avatar_url: string | null;
  } | null;
};

// ---------- Feed ----------

export async function getFeed(
  userId: string,
  before?: string,
  limit = 20
): Promise<FeedItem[]> {
  const { data, error } = await supabase.rpc('get_activity_feed', {
    p_user_id: userId,
    p_before: before ?? null,
    p_limit: limit,
  });
  if (error) {
    console.warn('get_activity_feed failed:', error.message);
    return [];
  }
  const rows = (data as FeedItem[]) ?? [];
  return enrichWithReflections(rows);
}

/** A single feed event by id, shaped like a FeedItem (for deep-linked threads). */
export async function getFeedEvent(eventId: string, viewerId: string): Promise<FeedItem | null> {
  const { data, error } = await supabase
    .from('feed_events')
    .select('id, user_id, event_type, session_id, book_id, metadata, props_count, comments_count, created_at')
    .eq('id', eventId)
    .maybeSingle();
  if (error || !data) {
    if (error) console.warn('getFeedEvent failed:', error.message);
    return null;
  }
  const row = data as Omit<
    FeedItem,
    'username' | 'display_name' | 'avatar_url' | 'current_user_has_propped' | 'reflection'
  >;

  // Fetch author + viewer's prop state separately (embeds on feed_events are
  // unreliable because it has two FKs into different tables).
  const [author, propRes] = await Promise.all([
    getPublicUser(row.user_id),
    supabase
      .from('props')
      .select('user_id')
      .eq('feed_event_id', eventId)
      .eq('user_id', viewerId)
      .maybeSingle(),
  ]);

  return {
    id: row.id,
    user_id: row.user_id,
    username: author?.username ?? null,
    display_name: author?.display_name ?? null,
    avatar_url: author?.avatar_url ?? null,
    event_type: row.event_type,
    session_id: row.session_id,
    book_id: row.book_id,
    metadata: row.metadata ?? {},
    props_count: row.props_count ?? 0,
    comments_count: row.comments_count ?? 0,
    created_at: row.created_at,
    current_user_has_propped: !!propRes.data,
  };
}

/** Another user's activity feed (their own events only). */
export async function getUserProfileFeed(
  profileId: string,
  viewerId: string,
  limit = 30
): Promise<FeedItem[]> {
  const { data, error } = await supabase.rpc('get_user_profile_feed', {
    p_profile_id: profileId,
    p_viewer_id: viewerId,
    p_limit: limit,
  });
  if (error) {
    console.warn('get_user_profile_feed failed:', error.message);
    return [];
  }
  return (data as FeedItem[]) ?? [];
}

async function enrichWithReflections(rows: FeedItem[]): Promise<FeedItem[]> {
  const sessionIds = rows
    .filter((r) => r.event_type === 'session' && !!r.session_id)
    .map((r) => r.session_id as string);
  if (sessionIds.length === 0) return rows;
  const map = await getReflectionsBySessionIds(sessionIds);
  if (map.size === 0) return rows;
  return rows.map((r) =>
    r.session_id && map.has(r.session_id)
      ? {
          ...r,
          reflection: {
            question_text: map.get(r.session_id)!.question_text,
            response_text: map.get(r.session_id)!.response_text,
          },
        }
      : r
  );
}

// ---------- Props ----------

export type PropResult = { ok: true } | { ok: false; message: string };

export async function giveProps(userId: string, feedEventId: string): Promise<PropResult> {
  const { error } = await supabase
    .from('props')
    .insert({ user_id: userId, feed_event_id: feedEventId });
  if (error && error.code !== '23505') {
    console.warn('giveProps failed:', error.message, error);
    return { ok: false, message: error.message };
  }
  return { ok: true };
}

export async function removeProps(userId: string, feedEventId: string): Promise<PropResult> {
  const { error } = await supabase
    .from('props')
    .delete()
    .eq('user_id', userId)
    .eq('feed_event_id', feedEventId);
  if (error) {
    console.warn('removeProps failed:', error.message, error);
    return { ok: false, message: error.message };
  }
  return { ok: true };
}

// ---------- Sessions ----------

// RLS (`sessions write own` — for all, owner-only) already restricts this to
// the session owner, so we don't need an auth check here.
export async function deleteSession(sessionId: string): Promise<boolean> {
  const { error } = await supabase
    .from('reading_sessions')
    .delete()
    .eq('id', sessionId);
  if (error) {
    console.warn('deleteSession failed:', error.message);
    return false;
  }
  return true;
}

// ---------- Comments ----------

export async function getComments(feedEventId: string): Promise<Comment[]> {
  const { data, error } = await supabase
    .from('comments')
    .select(`
      id, feed_event_id, user_id, body, created_at,
      author:users (username, display_name, avatar_url)
    `)
    .eq('feed_event_id', feedEventId)
    .order('created_at', { ascending: true });
  if (error) {
    console.warn('getComments failed:', error.message);
    return [];
  }
  return ((data ?? []) as unknown as Comment[]).map((row) => ({ ...row, author: row.author ?? null }));
}

export async function addComment(
  userId: string,
  feedEventId: string,
  body: string
): Promise<Comment | null> {
  const trimmed = body.trim();
  if (!trimmed) return null;
  const { data, error } = await supabase
    .from('comments')
    .insert({ user_id: userId, feed_event_id: feedEventId, body: trimmed })
    .select(`
      id, feed_event_id, user_id, body, created_at,
      author:users (username, display_name, avatar_url)
    `)
    .single();
  if (error) {
    console.warn('addComment failed:', error.message);
    return null;
  }
  const row = data as unknown as Comment;
  return { ...row, author: row.author ?? null };
}

// ---------- Follows ----------

export async function followUser(followerId: string, followingId: string): Promise<boolean> {
  if (followerId === followingId) return false;
  const { error } = await supabase
    .from('follows')
    .insert({ follower_id: followerId, following_id: followingId });
  if (error && error.code !== '23505') {
    console.warn('followUser failed:', error.message);
    return false;
  }
  return true;
}

export async function unfollowUser(followerId: string, followingId: string): Promise<boolean> {
  const { error } = await supabase
    .from('follows')
    .delete()
    .eq('follower_id', followerId)
    .eq('following_id', followingId);
  if (error) {
    console.warn('unfollowUser failed:', error.message);
    return false;
  }
  return true;
}

export async function isFollowing(
  followerId: string,
  followingId: string
): Promise<boolean> {
  const { data, error } = await supabase
    .from('follows')
    .select('follower_id')
    .eq('follower_id', followerId)
    .eq('following_id', followingId)
    .maybeSingle();
  if (error) {
    console.warn('isFollowing failed:', error.message);
    return false;
  }
  return !!data;
}

export async function getFollowCounts(userId: string): Promise<FollowCounts> {
  const { data, error } = await supabase.rpc('get_follow_counts', { p_user_id: userId });
  if (error) {
    console.warn('get_follow_counts failed:', error.message);
    return { followers: 0, following: 0 };
  }
  const row = Array.isArray(data) ? data[0] : data;
  return row ?? { followers: 0, following: 0 };
}

// ---------- Users ----------

export async function searchUsers(query: string, limit = 20): Promise<PublicUser[]> {
  const trimmed = query.trim();
  if (trimmed.length < 1) return [];
  const { data, error } = await supabase
    .from('users')
    .select('id, username, display_name, avatar_url, bio')
    .or(`username.ilike.%${trimmed}%,display_name.ilike.%${trimmed}%`)
    .limit(limit);
  if (error) {
    console.warn('searchUsers failed:', error.message);
    return [];
  }
  return (data as PublicUser[]) ?? [];
}

export async function getPublicUser(userId: string): Promise<PublicUser | null> {
  const { data, error } = await supabase
    .from('users')
    .select('id, username, display_name, avatar_url, bio')
    .eq('id', userId)
    .maybeSingle();
  if (error) {
    console.warn('getPublicUser failed:', error.message);
    return null;
  }
  return (data as PublicUser) ?? null;
}

// ---------- Push tokens ----------

export async function registerPushToken(
  userId: string,
  token: string,
  platform: 'ios' | 'android' | 'web'
): Promise<void> {
  const { error } = await supabase
    .from('push_tokens')
    .upsert(
      { user_id: userId, token, platform, updated_at: new Date().toISOString() },
      { onConflict: 'user_id,token' }
    );
  if (error) console.warn('registerPushToken failed:', error.message);
}
