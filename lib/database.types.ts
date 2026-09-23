export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.5"
  }
  public: {
    Tables: {
      books: {
        Row: {
          author: string
          cover_url: string | null
          created_at: string
          estimated_word_count: number | null
          genres: string[] | null
          id: string
          isbn: string | null
          open_library_key: string | null
          standardized_pages: number | null
          title: string
          total_pages: number | null
          word_count_source: string | null
          words_per_physical_page: number | null
        }
        Insert: {
          author: string
          cover_url?: string | null
          created_at?: string
          estimated_word_count?: number | null
          genres?: string[] | null
          id?: string
          isbn?: string | null
          open_library_key?: string | null
          standardized_pages?: number | null
          title: string
          total_pages?: number | null
          word_count_source?: string | null
          words_per_physical_page?: number | null
        }
        Update: {
          author?: string
          cover_url?: string | null
          created_at?: string
          estimated_word_count?: number | null
          genres?: string[] | null
          id?: string
          isbn?: string | null
          open_library_key?: string | null
          standardized_pages?: number | null
          title?: string
          total_pages?: number | null
          word_count_source?: string | null
          words_per_physical_page?: number | null
        }
        Relationships: []
      }
      challenge_participants: {
        Row: {
          challenge_id: string
          completed: boolean
          current_progress: number
          joined_at: string
          user_id: string
        }
        Insert: {
          challenge_id: string
          completed?: boolean
          current_progress?: number
          joined_at?: string
          user_id: string
        }
        Update: {
          challenge_id?: string
          completed?: boolean
          current_progress?: number
          joined_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "challenge_participants_challenge_id_fkey"
            columns: ["challenge_id"]
            isOneToOne: false
            referencedRelation: "challenges"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "challenge_participants_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      challenges: {
        Row: {
          created_at: string
          creator_id: string | null
          description: string | null
          end_date: string
          id: string
          is_public: boolean
          start_date: string
          target_value: number
          title: string
          type: string
        }
        Insert: {
          created_at?: string
          creator_id?: string | null
          description?: string | null
          end_date: string
          id?: string
          is_public?: boolean
          start_date: string
          target_value: number
          title: string
          type: string
        }
        Update: {
          created_at?: string
          creator_id?: string | null
          description?: string | null
          end_date?: string
          id?: string
          is_public?: boolean
          start_date?: string
          target_value?: number
          title?: string
          type?: string
        }
        Relationships: [
          {
            foreignKeyName: "challenges_creator_id_fkey"
            columns: ["creator_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      comments: {
        Row: {
          body: string
          created_at: string
          feed_event_id: string
          id: string
          parent_comment_id: string | null
          user_id: string
        }
        Insert: {
          body: string
          created_at?: string
          feed_event_id: string
          id?: string
          parent_comment_id?: string | null
          user_id: string
        }
        Update: {
          body?: string
          created_at?: string
          feed_event_id?: string
          id?: string
          parent_comment_id?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "comments_feed_event_id_fkey"
            columns: ["feed_event_id"]
            isOneToOne: false
            referencedRelation: "feed_events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "comments_parent_comment_id_fkey"
            columns: ["parent_comment_id"]
            isOneToOne: false
            referencedRelation: "comments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "comments_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      feed_events: {
        Row: {
          book_id: string | null
          comments_count: number
          created_at: string
          event_type: string
          id: string
          metadata: Json
          props_count: number
          session_id: string | null
          user_id: string
        }
        Insert: {
          book_id?: string | null
          comments_count?: number
          created_at?: string
          event_type: string
          id?: string
          metadata?: Json
          props_count?: number
          session_id?: string | null
          user_id: string
        }
        Update: {
          book_id?: string | null
          comments_count?: number
          created_at?: string
          event_type?: string
          id?: string
          metadata?: Json
          props_count?: number
          session_id?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "feed_events_book_id_fkey"
            columns: ["book_id"]
            isOneToOne: false
            referencedRelation: "books"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "feed_events_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "reading_sessions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "feed_events_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      feedback: {
        Row: {
          category: string | null
          created_at: string
          id: string
          message: string
          user_id: string | null
        }
        Insert: {
          category?: string | null
          created_at?: string
          id?: string
          message: string
          user_id?: string | null
        }
        Update: {
          category?: string | null
          created_at?: string
          id?: string
          message?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "feedback_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      follows: {
        Row: {
          created_at: string
          follower_id: string
          following_id: string
        }
        Insert: {
          created_at?: string
          follower_id: string
          following_id: string
        }
        Update: {
          created_at?: string
          follower_id?: string
          following_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "follows_follower_id_fkey"
            columns: ["follower_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "follows_following_id_fkey"
            columns: ["following_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      notifications: {
        Row: {
          actor_id: string | null
          book_id: string | null
          created_at: string
          data: Json | null
          delivered_at: string | null
          id: string
          read_at: string | null
          session_id: string | null
          type: string
          user_id: string
        }
        Insert: {
          actor_id?: string | null
          book_id?: string | null
          created_at?: string
          data?: Json | null
          delivered_at?: string | null
          id?: string
          read_at?: string | null
          session_id?: string | null
          type: string
          user_id: string
        }
        Update: {
          actor_id?: string | null
          book_id?: string | null
          created_at?: string
          data?: Json | null
          delivered_at?: string | null
          id?: string
          read_at?: string | null
          session_id?: string | null
          type?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "notifications_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notifications_book_id_fkey"
            columns: ["book_id"]
            isOneToOne: false
            referencedRelation: "books"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notifications_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "reading_sessions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notifications_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      props: {
        Row: {
          created_at: string
          feed_event_id: string
          user_id: string
        }
        Insert: {
          created_at?: string
          feed_event_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          feed_event_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "props_feed_event_id_fkey"
            columns: ["feed_event_id"]
            isOneToOne: false
            referencedRelation: "feed_events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "props_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      push_tokens: {
        Row: {
          created_at: string
          platform: string | null
          token: string
          updated_at: string
          user_id: string
        }
        Insert: {
          created_at?: string
          platform?: string | null
          token: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          platform?: string | null
          token?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "push_tokens_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      reading_sessions: {
        Row: {
          book_id: string
          client_id: string | null
          comments_count: number
          created_at: string
          duration_minutes: number
          end_page: number | null
          estimated_end_page: number | null
          format: string | null
          id: string
          is_estimated: boolean
          is_imported: boolean
          is_live: boolean
          listening_minutes: number | null
          note: string | null
          pages_per_hour: number | null
          pages_read: number | null
          props_count: number
          rating: number | null
          start_page: number | null
          user_adjusted: boolean | null
          user_id: string
          verses: number | null
          verses_per_hour: number | null
        }
        Insert: {
          book_id: string
          client_id?: string | null
          comments_count?: number
          created_at?: string
          duration_minutes: number
          end_page?: number | null
          estimated_end_page?: number | null
          format?: string | null
          id?: string
          is_estimated?: boolean
          is_imported?: boolean
          is_live?: boolean
          listening_minutes?: number | null
          note?: string | null
          pages_per_hour?: number | null
          pages_read?: number | null
          props_count?: number
          rating?: number | null
          start_page?: number | null
          user_adjusted?: boolean | null
          user_id: string
          verses?: number | null
          verses_per_hour?: number | null
        }
        Update: {
          book_id?: string
          client_id?: string | null
          comments_count?: number
          created_at?: string
          duration_minutes?: number
          end_page?: number | null
          estimated_end_page?: number | null
          format?: string | null
          id?: string
          is_estimated?: boolean
          is_imported?: boolean
          is_live?: boolean
          listening_minutes?: number | null
          note?: string | null
          pages_per_hour?: number | null
          pages_read?: number | null
          props_count?: number
          rating?: number | null
          start_page?: number | null
          user_adjusted?: boolean | null
          user_id?: string
          verses?: number | null
          verses_per_hour?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "reading_sessions_book_id_fkey"
            columns: ["book_id"]
            isOneToOne: false
            referencedRelation: "books"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reading_sessions_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      reflection_questions: {
        Row: {
          book_id: string | null
          created_at: string
          id: string
          progress_bucket: string
          question_text: string
          source: string
        }
        Insert: {
          book_id?: string | null
          created_at?: string
          id?: string
          progress_bucket: string
          question_text: string
          source?: string
        }
        Update: {
          book_id?: string | null
          created_at?: string
          id?: string
          progress_bucket?: string
          question_text?: string
          source?: string
        }
        Relationships: [
          {
            foreignKeyName: "reflection_questions_book_id_fkey"
            columns: ["book_id"]
            isOneToOne: false
            referencedRelation: "books"
            referencedColumns: ["id"]
          },
        ]
      }
      reflections: {
        Row: {
          book_id: string
          created_at: string
          id: string
          progress_percentage: number | null
          question_id: string | null
          question_text: string
          response_text: string
          session_id: string
          user_id: string
        }
        Insert: {
          book_id: string
          created_at?: string
          id?: string
          progress_percentage?: number | null
          question_id?: string | null
          question_text: string
          response_text: string
          session_id: string
          user_id: string
        }
        Update: {
          book_id?: string
          created_at?: string
          id?: string
          progress_percentage?: number | null
          question_id?: string | null
          question_text?: string
          response_text?: string
          session_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "reflections_book_id_fkey"
            columns: ["book_id"]
            isOneToOne: false
            referencedRelation: "books"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reflections_question_id_fkey"
            columns: ["question_id"]
            isOneToOne: false
            referencedRelation: "reflection_questions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reflections_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: true
            referencedRelation: "reading_sessions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reflections_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      sticker_pulls: {
        Row: {
          feed_event_id: string
          pulled_at: string
          sticker_id: number
          user_id: string
        }
        Insert: {
          feed_event_id: string
          pulled_at?: string
          sticker_id: number
          user_id: string
        }
        Update: {
          feed_event_id?: string
          pulled_at?: string
          sticker_id?: number
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "sticker_pulls_feed_event_id_fkey"
            columns: ["feed_event_id"]
            isOneToOne: true
            referencedRelation: "feed_events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sticker_pulls_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      user_badges: {
        Row: {
          badge_tier: string
          badge_type: string
          earned_at: string
          user_id: string
        }
        Insert: {
          badge_tier: string
          badge_type: string
          earned_at?: string
          user_id: string
        }
        Update: {
          badge_tier?: string
          badge_type?: string
          earned_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_badges_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      user_books: {
        Row: {
          average_pace: number | null
          book_id: string
          created_at: string
          current_page: number
          current_verse: number
          finished_at: string | null
          goodreads_book_id: string | null
          import_source: string | null
          imported_at: string | null
          is_private: boolean
          last_reflection_shown_at: string | null
          started_at: string | null
          status: string
          total_time_minutes: number
          user_id: string
        }
        Insert: {
          average_pace?: number | null
          book_id: string
          created_at?: string
          current_page?: number
          current_verse?: number
          finished_at?: string | null
          goodreads_book_id?: string | null
          import_source?: string | null
          imported_at?: string | null
          is_private?: boolean
          last_reflection_shown_at?: string | null
          started_at?: string | null
          status: string
          total_time_minutes?: number
          user_id: string
        }
        Update: {
          average_pace?: number | null
          book_id?: string
          created_at?: string
          current_page?: number
          current_verse?: number
          finished_at?: string | null
          goodreads_book_id?: string | null
          import_source?: string | null
          imported_at?: string | null
          is_private?: boolean
          last_reflection_shown_at?: string | null
          started_at?: string | null
          status?: string
          total_time_minutes?: number
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_books_book_id_fkey"
            columns: ["book_id"]
            isOneToOne: false
            referencedRelation: "books"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "user_books_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      user_goals: {
        Row: {
          created_at: string
          goal_type: string
          id: string
          milestones_hit: Json
          target_value: number
          updated_at: string
          user_id: string
          year: number
        }
        Insert: {
          created_at?: string
          goal_type?: string
          id?: string
          milestones_hit?: Json
          target_value: number
          updated_at?: string
          user_id: string
          year: number
        }
        Update: {
          created_at?: string
          goal_type?: string
          id?: string
          milestones_hit?: Json
          target_value?: number
          updated_at?: string
          user_id?: string
          year?: number
        }
        Relationships: [
          {
            foreignKeyName: "user_goals_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      user_seen_questions: {
        Row: {
          question_id: string
          seen_at: string
          user_id: string
        }
        Insert: {
          question_id: string
          seen_at?: string
          user_id: string
        }
        Update: {
          question_id?: string
          seen_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_seen_questions_question_id_fkey"
            columns: ["question_id"]
            isOneToOne: false
            referencedRelation: "reflection_questions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "user_seen_questions_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      user_stickers: {
        Row: {
          count: number
          first_pulled_at: string
          last_pulled_at: string
          sticker_id: number
          user_id: string
        }
        Insert: {
          count?: number
          first_pulled_at?: string
          last_pulled_at?: string
          sticker_id: number
          user_id: string
        }
        Update: {
          count?: number
          first_pulled_at?: string
          last_pulled_at?: string
          sticker_id?: number
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_stickers_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      user_streaks: {
        Row: {
          current_streak: number
          last_active_date: string | null
          longest_streak: number
          streak_freeze_used_at: string | null
          updated_at: string
          user_id: string
        }
        Insert: {
          current_streak?: number
          last_active_date?: string | null
          longest_streak?: number
          streak_freeze_used_at?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          current_streak?: number
          last_active_date?: string | null
          longest_streak?: number
          streak_freeze_used_at?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_streaks_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      users: {
        Row: {
          avatar_url: string | null
          bio: string | null
          created_at: string
          display_name: string | null
          id: string
          onboarded_at: string | null
          reflection_cooloff_until: string | null
          reflection_skip_count: number
          timezone: string
          username: string | null
          weekly_goal_pages: number | null
        }
        Insert: {
          avatar_url?: string | null
          bio?: string | null
          created_at?: string
          display_name?: string | null
          id: string
          onboarded_at?: string | null
          reflection_cooloff_until?: string | null
          reflection_skip_count?: number
          timezone?: string
          username?: string | null
          weekly_goal_pages?: number | null
        }
        Update: {
          avatar_url?: string | null
          bio?: string | null
          created_at?: string
          display_name?: string | null
          id?: string
          onboarded_at?: string | null
          reflection_cooloff_until?: string | null
          reflection_skip_count?: number
          timezone?: string
          username?: string | null
          weekly_goal_pages?: number | null
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      award_streak_badges: {
        Args: { p_streak: number; p_user_id: string }
        Returns: undefined
      }
      backfill_session_verses: { Args: never; Returns: number }
      book_is_private: {
        Args: { p_book: string; p_user: string }
        Returns: boolean
      }
      get_activity_feed: {
        Args: { p_before?: string; p_limit?: number; p_user_id: string }
        Returns: {
          avatar_url: string
          book_id: string
          comments_count: number
          created_at: string
          current_user_has_propped: boolean
          display_name: string
          event_type: string
          id: string
          metadata: Json
          props_count: number
          session_id: string
          user_id: string
          username: string
        }[]
      }
      get_annual_goal_progress: {
        Args: { p_user_id: string }
        Returns: {
          current_verses: number
          milestones_hit: Json
          needed_per_day: number
          on_track: boolean
          pace_status: string
          percentage: number
          projected_total: number
          target_value: number
          year: number
        }[]
      }
      get_daily_pages: {
        Args: { p_end: string; p_start: string; p_user_id: string }
        Returns: {
          day: string
          minutes: number
          pages: number
          session_count: number
          verses: number
        }[]
      }
      get_follow_counts: {
        Args: { p_user_id: string }
        Returns: {
          followers: number
          following: number
        }[]
      }
      get_followers: {
        Args: { p_limit?: number; p_offset?: number; p_user_id: string }
        Returns: {
          avatar_url: string
          bio: string
          display_name: string
          id: string
          username: string
        }[]
      }
      get_following: {
        Args: { p_limit?: number; p_offset?: number; p_user_id: string }
        Returns: {
          avatar_url: string
          bio: string
          display_name: string
          id: string
          username: string
        }[]
      }
      get_friend_recommendations: {
        Args: { p_limit?: number; p_user_id: string }
        Returns: {
          avatar_url: string
          bio: string
          created_at: string
          display_name: string
          id: string
          mutual_count: number
          pages_this_month: number
          reason: string
          username: string
        }[]
      }
      get_leaderboard: {
        Args: { p_days?: number; p_limit?: number; p_user_id: string }
        Returns: {
          avatar_url: string
          display_name: string
          id: string
          pages: number
          rank: number
          sessions: number
          username: string
          verses: number
        }[]
      }
      get_personal_records: {
        Args: { p_user_id: string }
        Returns: {
          fastest_pace: number
          fastest_verses_per_hour: number
          longest_duration_min: number
          longest_streak_days: number
          max_pages_session: number
          max_pages_week: number
          max_verses_session: number
          max_verses_week: number
        }[]
      }
      get_suggested_follows: {
        Args: { p_limit?: number; p_user_id: string }
        Returns: {
          avatar_url: string
          bio: string
          display_name: string
          id: string
          pages_this_month: number
          username: string
        }[]
      }
      get_user_lifetime_stats: {
        Args: { p_tz?: string; p_user_id: string }
        Returns: {
          avg_weekly_pages: number
          avg_weekly_verses: number
          books_finished: number
          current_streak: number
          total_pages: number
          total_sessions: number
          total_verses: number
        }[]
      }
      get_user_profile_feed: {
        Args: { p_limit?: number; p_profile_id: string; p_viewer_id: string }
        Returns: {
          avatar_url: string
          book_id: string
          comments_count: number
          created_at: string
          current_user_has_propped: boolean
          display_name: string
          event_type: string
          id: string
          metadata: Json
          props_count: number
          session_id: string
          user_id: string
          username: string
        }[]
      }
      get_user_reading_pace: {
        Args: { p_user_id: string }
        Returns: {
          pace: number
          raw_pages_per_minute: number
          session_count: number
          verses_per_minute: number
        }[]
      }
      get_user_stats: {
        Args: { p_end: string; p_start: string; p_user_id: string }
        Returns: {
          avg_pace: number
          avg_verses_per_hour: number
          session_count: number
          total_minutes: number
          total_pages: number
          total_verses: number
        }[]
      }
      get_weekly_pages: {
        Args: { p_end: string; p_start: string; p_user_id: string }
        Returns: {
          avg_pace: number
          avg_verses_per_hour: number
          minutes: number
          pages: number
          verses: number
          week_start: string
        }[]
      }
      log_reading_session: {
        Args: {
          p_book_id: string
          p_client_id: string
          p_duration_minutes: number
          p_end_page?: number
          p_format?: string
          p_is_live?: boolean
          p_note?: string
          p_rating?: number
          p_start_page?: number
        }
        Returns: string
      }
      next_reflection_question: {
        Args: { p_book_id: string; p_bucket: string; p_user_id: string }
        Returns: {
          book_id: string
          id: string
          progress_bucket: string
          question_text: string
          source: string
        }[]
      }
      pull_sticker: { Args: { p_feed_event_id: string }; Returns: number }
      reflection_bucket: { Args: { p_pct: number }; Returns: string }
      show_limit: { Args: never; Returns: number }
      show_trgm: { Args: { "": string }; Returns: string[] }
      streaks_at_risk_check: { Args: never; Returns: undefined }
      streaks_nightly_sweep: { Args: never; Returns: undefined }
      streaks_weekly_freeze_reset: { Args: never; Returns: undefined }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {},
  },
} as const
