'use client';

import { useEffect } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { useAuth } from '@/lib/auth-context';
import { AppShell } from '@/components/AppShell';

export default function AppLayout({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const { session, profile, loading } = useAuth();

  useEffect(() => {
    if (loading) return;
    if (!session) {
      router.replace('/login');
    } else if (!profile?.onboarded_at) {
      router.replace('/onboarding');
    }
  }, [loading, session, profile, router, pathname]);

  if (loading || !session || !profile?.onboarded_at) {
    return (
      <div className="flex min-h-dvh items-center justify-center">
        <span className="h-6 w-6 animate-spin rounded-full border-2 border-line border-t-accent-ink" />
      </div>
    );
  }

  return <AppShell>{children}</AppShell>;
}
