'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { ShieldAlert } from 'lucide-react';
import { Sidebar } from './Sidebar';
import { TopNav } from './TopNav';
import { Breadcrumbs } from './Breadcrumbs';
import { GlobalSearchModal } from './GlobalSearchModal';
import { useUser } from '@/lib/auth/UserContext';
import { isManagerOrAbove } from '@/lib/auth/rbac';
import { isRouteAllowedForRole } from '@/lib/navigation/sidebar-config';

export function AppShell({ children }: { children: React.ReactNode }) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const pathname = usePathname();
  const router = useRouter();
  const { user, isAuthenticatedSession, sessionLoading } = useUser();

  const shouldRedirectEmployeeFromRoot =
    isAuthenticatedSession &&
    !sessionLoading &&
    pathname === '/' &&
    !isManagerOrAbove(user.role);

  const routeRestricted =
    isAuthenticatedSession &&
    !sessionLoading &&
    !shouldRedirectEmployeeFromRoot &&
    !isRouteAllowedForRole(pathname, user.role, user.employeeId);

  useEffect(() => {
    if (typeof window === 'undefined' || pathname === '/reset-password') return;
    const hash = window.location.hash || '';
    const search = window.location.search || '';
    if (
      hash.includes('type=recovery') ||
      search.includes('type=recovery') ||
      hash.includes('error_code=otp_expired')
    ) {
      window.location.replace(`/reset-password${search}${hash}`);
      return;
    }
  }, [pathname]);

  useEffect(() => {
    if (shouldRedirectEmployeeFromRoot) {
      router.replace('/my-workspace');
    }
  }, [shouldRedirectEmployeeFromRoot, router]);

  useEffect(() => {
    const handleGlobalKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', handleGlobalKey);
    return () => window.removeEventListener('keydown', handleGlobalKey);
  }, []);

  return (
    <div className="flex min-h-screen overflow-x-hidden bg-[var(--bg-workspace)] text-[var(--text-primary)]">
      <Sidebar
        mobileOpen={mobileOpen}
        onCloseMobile={() => setMobileOpen(false)}
      />

      <div className="flex min-w-0 flex-1 flex-col">
        <TopNav
          onOpenMobileMenu={() => setMobileOpen(true)}
          onOpenSearch={() => setSearchOpen(true)}
        />

        <main className="flex-1 px-4 py-5 sm:px-6 lg:px-8">
          <div className="mx-auto max-w-[1440px] space-y-5">
            <Breadcrumbs />
            {shouldRedirectEmployeeFromRoot ? (
              <div className="aura-card p-8 text-center text-xs text-[var(--text-muted)]">
                Redirecting to My Workspace...
              </div>
            ) : routeRestricted ? (
              <div className="aura-card mx-auto max-w-lg p-8 text-center space-y-3">
                <ShieldAlert className="mx-auto h-9 w-9 text-[var(--status-overdue)]" />
                <h1 className="font-brand text-2xl text-[var(--text-primary)]">
                  403 — Access Restricted
                </h1>
                <p className="text-xs text-[var(--text-muted)]">
                  Your current role ({user.roleTitle}) does not have permission to access this administrative or restricted module.
                </p>
                <div className="pt-2">
                  <Link
                    href={isManagerOrAbove(user.role) ? '/' : '/my-workspace'}
                    className="inline-flex items-center rounded-xl px-4 py-2 text-xs font-medium text-white"
                    style={{ backgroundColor: 'var(--accent-primary)' }}
                  >
                    Return to Authorized Workspace
                  </Link>
                </div>
              </div>
            ) : (
              children
            )}
          </div>
        </main>
      </div>

      <GlobalSearchModal
        open={searchOpen}
        onClose={() => setSearchOpen(false)}
      />
    </div>
  );
}
