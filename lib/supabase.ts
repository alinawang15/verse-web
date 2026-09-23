import { createBrowserClient } from '@supabase/ssr';
import type { Database } from './database.types';

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL ?? 'https://YOUR-PROJECT.supabase.co';
const SUPABASE_ANON_KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? 'YOUR-ANON-KEY';

// Browser Supabase client. Shared by client components and the ported `lib/*`
// business logic (which import `{ supabase }` from here, same as the RN app did).
// On web, @supabase/ssr persists the session in cookies so the server can read it too.
export const supabase = createBrowserClient<Database>(SUPABASE_URL, SUPABASE_ANON_KEY);

export const hasSupabaseConfig =
  SUPABASE_URL.startsWith('https://') && !SUPABASE_URL.includes('YOUR-PROJECT');
