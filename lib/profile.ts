import { supabase } from './supabase';
import type { PublicUser } from './social';

export type LifetimeStats = {
  total_pages: number;
  total_verses: number;
  total_sessions: number;
  books_finished: number;
  current_streak: number;
  longest_streak: number;
  freeze_available: boolean;
  freeze_used_at: string | null;
  avg_weekly_pages: number;
  avg_weekly_verses: number;
};

const EMPTY_STATS: LifetimeStats = {
  total_pages: 0,
  total_verses: 0,
  total_sessions: 0,
  books_finished: 0,
  current_streak: 0,
  longest_streak: 0,
  freeze_available: true,
  freeze_used_at: null,
  avg_weekly_pages: 0,
  avg_weekly_verses: 0,
};

export type LeaderboardRow = {
  id: string;
  username: string | null;
  display_name: string | null;
  avatar_url: string | null;
  pages: number;
  verses: number;
  sessions: number;
  rank: number;
};

export type SuggestedUser = PublicUser & { pages_this_month: number };

export type RecommendationReason = 'mutual' | 'active' | 'new';

export type RecommendedUser = PublicUser & {
  reason: RecommendationReason;
  mutual_count: number;
  pages_this_month: number;
  created_at: string | null;
};

function getLocalTimeZone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  } catch {
    return 'UTC';
  }
}

export async function getLifetimeStats(userId: string): Promise<LifetimeStats> {
  const { data, error } = await supabase.rpc('get_user_lifetime_stats', {
    p_user_id: userId,
    p_tz: getLocalTimeZone(),
  });
  if (error) {
    console.warn('get_user_lifetime_stats failed:', error.message);
    return EMPTY_STATS;
  }
  const row = Array.isArray(data) ? data[0] : data;
  return row ? { ...EMPTY_STATS, ...row } : EMPTY_STATS;
}

export async function getFollowersList(userId: string, limit = 50): Promise<PublicUser[]> {
  const { data, error } = await supabase.rpc('get_followers', {
    p_user_id: userId,
    p_limit: limit,
    p_offset: 0,
  });
  if (error) {
    console.warn('get_followers failed:', error.message);
    return [];
  }
  return (data as PublicUser[]) ?? [];
}

export async function getFollowingList(userId: string, limit = 50): Promise<PublicUser[]> {
  const { data, error } = await supabase.rpc('get_following', {
    p_user_id: userId,
    p_limit: limit,
    p_offset: 0,
  });
  if (error) {
    console.warn('get_following failed:', error.message);
    return [];
  }
  return (data as PublicUser[]) ?? [];
}

export async function getSuggestedFollows(userId: string, limit = 10): Promise<SuggestedUser[]> {
  const { data, error } = await supabase.rpc('get_suggested_follows', {
    p_user_id: userId,
    p_limit: limit,
  });
  if (error) {
    console.warn('get_suggested_follows failed:', error.message);
    return [];
  }
  return (data as SuggestedUser[]) ?? [];
}

export async function getFriendRecommendations(
  userId: string,
  limit = 20
): Promise<RecommendedUser[]> {
  const { data, error } = await supabase.rpc('get_friend_recommendations', {
    p_user_id: userId,
    p_limit: limit,
  });
  if (!error && data) return (data as RecommendedUser[]) ?? [];

  const missingFn =
    !!error &&
    (error.code === 'PGRST202' ||
      error.code === 'PGRST200' ||
      /function .* (does not exist|not found)/i.test(error.message ?? '') ||
      /not find the function/i.test(error.message ?? ''));

  if (!missingFn && error) {
    console.warn('get_friend_recommendations failed:', error.message);
  }

  // Fallback 1: try the simpler suggested-follows RPC.
  const fallback = await getSuggestedFollows(userId, limit);
  if (fallback.length > 0) {
    return fallback.map((u) => ({
      ...u,
      reason: u.pages_this_month > 0 ? 'active' : 'new',
      mutual_count: 0,
      created_at: null,
    }));
  }

  // Fallback 2: direct query — show recently-active users we don't already follow.
  return await getRecommendationsViaDirectQuery(userId, limit);
}

async function getRecommendationsViaDirectQuery(
  userId: string,
  limit: number
): Promise<RecommendedUser[]> {
  const { data: users, error } = await supabase
    .from('users')
    .select('id, username, display_name, avatar_url, bio, created_at')
    .neq('id', userId)
    .order('created_at', { ascending: false })
    .limit(limit);
  if (error) {
    console.warn('recommendations direct query failed:', error.message);
    return [];
  }

  const thirtyDaysAgo = Date.now() - 30 * 24 * 60 * 60 * 1000;
  type UserRow = Pick<RecommendedUser, 'id' | 'username' | 'display_name' | 'avatar_url' | 'bio'> & {
    created_at: string | null;
  };
  return ((users ?? []) as UserRow[]).map((u) => {
    const createdMs = u.created_at ? Date.parse(u.created_at) : 0;
    return {
      id: u.id,
      username: u.username,
      display_name: u.display_name,
      avatar_url: u.avatar_url,
      bio: u.bio,
      reason: createdMs > thirtyDaysAgo ? 'new' : 'active',
      mutual_count: 0,
      pages_this_month: 0,
      created_at: u.created_at ?? null,
    };
  });
}

export async function getFollowingIds(userId: string): Promise<Set<string>> {
  const { data, error } = await supabase
    .from('follows')
    .select('following_id')
    .eq('follower_id', userId);
  if (error) {
    console.warn('getFollowingIds failed:', error.message);
    return new Set();
  }
  return new Set(((data ?? []) as { following_id: string }[]).map((r) => r.following_id));
}

export async function getLeaderboard(
  userId: string,
  days = 7,
  limit = 50
): Promise<LeaderboardRow[]> {
  const { data, error } = await supabase.rpc('get_leaderboard', {
    p_user_id: userId,
    p_days: days,
    p_limit: limit,
  });
  if (error) {
    console.warn('get_leaderboard failed:', error.message);
    return [];
  }
  return (data as LeaderboardRow[]) ?? [];
}

// ---------- Badges ----------
//
// Badges are computed client-side from lifetime stats + library counts. This keeps
// the spec in one place and avoids a separate table for something that's purely derivable.

export type Badge = {
  id: string;
  label: string;
  description: string;
  icon: 'flash' | 'library' | 'trophy' | 'flame' | 'trending-up' | 'star' | 'ribbon' | 'rocket';
  earned: boolean;
  threshold?: number;
  current?: number;
};

export function computeBadges(stats: LifetimeStats, booksFinished: number): Badge[] {
  return [
    {
      id: 'first_session',
      label: 'First page',
      description: 'Log your first reading session',
      icon: 'flash',
      earned: stats.total_sessions >= 1,
      threshold: 1,
      current: stats.total_sessions,
    },
    {
      id: 'first_book',
      label: 'Book club',
      description: 'Finish your first book',
      icon: 'library',
      earned: booksFinished >= 1,
      threshold: 1,
      current: booksFinished,
    },
    {
      id: 'five_books',
      label: 'Shelf stacker',
      description: 'Finish 5 books',
      icon: 'trophy',
      earned: booksFinished >= 5,
      threshold: 5,
      current: booksFinished,
    },
    {
      id: 'streak_7',
      label: 'Week warrior',
      description: '7-day reading streak',
      icon: 'flame',
      earned: stats.longest_streak >= 7,
      threshold: 7,
      current: stats.current_streak,
    },
    {
      id: 'pages_1000',
      label: 'Paperweight',
      description: 'Read 1,000 pages lifetime',
      icon: 'trending-up',
      earned: stats.total_pages >= 1000,
      threshold: 1000,
      current: stats.total_pages,
    },
    {
      id: 'streak_30',
      label: 'Devout',
      description: '30-day reading streak',
      icon: 'star',
      earned: stats.longest_streak >= 30,
      threshold: 30,
      current: stats.current_streak,
    },
    {
      id: 'streak_100',
      label: 'Centennial',
      description: '100-day reading streak',
      icon: 'trophy',
      earned: stats.longest_streak >= 100,
      threshold: 100,
      current: stats.current_streak,
    },
    {
      id: 'streak_365',
      label: 'Year of reading',
      description: '365-day reading streak',
      icon: 'ribbon',
      earned: stats.longest_streak >= 365,
      threshold: 365,
      current: stats.current_streak,
    },
    {
      id: 'pages_10k',
      label: 'Bookworm',
      description: '10,000 pages lifetime',
      icon: 'ribbon',
      earned: stats.total_pages >= 10000,
      threshold: 10000,
      current: stats.total_pages,
    },
    {
      id: 'sessions_100',
      label: 'Century',
      description: '100 reading sessions',
      icon: 'rocket',
      earned: stats.total_sessions >= 100,
      threshold: 100,
      current: stats.total_sessions,
    },
  ];
}
