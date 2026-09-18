'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useAuth } from '@/lib/auth-context';
import { FeedIcon, StatsIcon, TrophyIcon, PersonIcon, BookPlusIcon, BookshelfIcon } from './nav-icons';

type NavItem = {
  href: string;
  label: string;
  Icon: (p: { className?: string }) => React.ReactNode;
};

// Full nav for the desktop sidebar.
const NAV: NavItem[] = [
  { href: '/feed', label: 'Feed', Icon: FeedIcon },
  { href: '/bookshelf', label: 'Bookshelf', Icon: BookshelfIcon },
  { href: '/stats', label: 'Stats', Icon: StatsIcon },
  { href: '/leaderboard', label: 'Ranks', Icon: TrophyIcon },
  { href: '/profile', label: 'Profile', Icon: PersonIcon },
];

// Mobile bottom bar fits four tabs around the center button; Stats lives in
// the sidebar and is linked from the profile page.
const MOBILE_NAV: NavItem[] = [
  { href: '/feed', label: 'Feed', Icon: FeedIcon },
  { href: '/bookshelf', label: 'Shelf', Icon: BookshelfIcon },
  { href: '/leaderboard', label: 'Ranks', Icon: TrophyIcon },
  { href: '/profile', label: 'Profile', Icon: PersonIcon },
];

function isActive(pathname: string, href: string) {
  return pathname === href || pathname.startsWith(href + '/');
}

function FeedbackIcon({ className = 'h-[22px] w-[22px]' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
    </svg>
  );
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { profile, signOut } = useAuth();

  const displayName = profile?.display_name ?? profile?.username ?? 'Reader';

  return (
    <div className="flex min-h-dvh w-full">
      {/* Desktop sidebar */}
      <aside className="sticky top-0 hidden h-dvh w-60 shrink-0 flex-col border-r border-line bg-surface px-4 py-6 md:flex">
        <Link href="/feed" className="px-2 text-2xl font-black tracking-tight text-ink">
          Verse
        </Link>

        <nav className="mt-8 flex flex-col gap-1">
          {NAV.map(({ href, label, Icon }) => {
            const active = isActive(pathname, href);
            return (
              <Link
                key={href}
                href={href}
                className={
                  'flex items-center gap-3 rounded-xl px-3 py-2.5 text-[15px] font-bold transition ' +
                  (active ? 'bg-surface-2 text-ink' : 'text-muted hover:bg-surface-2 hover:text-ink')
                }
              >
                <Icon className={active ? 'text-accent-ink' : ''} />
                {label}
              </Link>
            );
          })}
        </nav>

        <Link
          href="/log"
          className="mt-4 flex items-center justify-center gap-2 rounded-full bg-accent px-4 py-3 text-[15px] font-extrabold text-accent-fg transition hover:brightness-105"
        >
          <BookPlusIcon className="h-5 w-5" />
          Log a session
        </Link>

        <div className="mt-auto pt-6">
          <Link
            href="/feedback"
            className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-[15px] font-bold text-muted transition hover:bg-surface-2 hover:text-ink"
          >
            <FeedbackIcon />
            Send feedback
          </Link>
          <div className="mt-2 flex items-center justify-between px-2">
            <span className="truncate text-sm font-bold text-muted">{displayName}</span>
            <button
              onClick={async () => {
                await signOut();
                router.replace('/login');
              }}
              className="text-xs font-bold text-faint transition hover:text-down"
            >
              Sign out
            </button>
          </div>
        </div>
      </aside>

      {/* Main column */}
      <div className="flex min-w-0 flex-1 flex-col pb-20 md:pb-0">
        {/* Mobile top bar */}
        <header className="sticky top-0 z-10 flex items-center justify-between border-b border-line bg-paper/90 px-5 py-4 backdrop-blur md:hidden">
          <Link href="/feed" className="text-xl font-black tracking-tight text-ink">
            Verse
          </Link>
          <div className="flex items-center gap-4">
            <Link
              href="/feedback"
              className="flex items-center gap-1.5 text-xs font-bold text-muted transition hover:text-ink"
            >
              <FeedbackIcon className="h-4 w-4" />
              Feedback
            </Link>
            <button
              onClick={async () => {
                await signOut();
                router.replace('/login');
              }}
              className="text-xs font-bold text-faint"
            >
              Sign out
            </button>
          </div>
        </header>

        <main className="w-full max-w-[1400px] flex-1 px-5 py-7 md:px-10 md:py-9">{children}</main>
      </div>

      {/* Mobile bottom tab bar */}
      <nav className="fixed inset-x-0 bottom-0 z-20 flex items-end justify-around border-t border-line bg-surface pb-6 pt-2 md:hidden">
        {MOBILE_NAV.slice(0, 2).map(({ href, label, Icon }) => (
          <TabLink key={href} href={href} label={label} Icon={Icon} active={isActive(pathname, href)} />
        ))}

        <Link
          href="/log"
          className="-mt-6 flex h-14 w-14 items-center justify-center rounded-full bg-accent text-accent-fg shadow-lg shadow-accent/40"
          aria-label="Log a session"
        >
          <BookPlusIcon className="h-6 w-6" />
        </Link>

        {MOBILE_NAV.slice(2).map(({ href, label, Icon }) => (
          <TabLink key={href} href={href} label={label} Icon={Icon} active={isActive(pathname, href)} />
        ))}
      </nav>
    </div>
  );
}

function TabLink({
  href,
  label,
  Icon,
  active,
}: NavItem & { active: boolean }) {
  return (
    <Link
      href={href}
      className={
        'flex w-16 flex-col items-center gap-1 ' + (active ? 'text-accent-ink' : 'text-faint')
      }
    >
      <Icon />
      <span className="micro-label">{label}</span>
    </Link>
  );
}
