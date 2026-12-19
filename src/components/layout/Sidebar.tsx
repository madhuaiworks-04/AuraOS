'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { ChevronDown, ChevronRight, X } from 'lucide-react';
import { getSidebarGroupsForRole, SIDEBAR_NAV_GROUPS } from '@/lib/navigation/sidebar-config';
import { useUser } from '@/lib/auth/UserContext';
import { NavIcon } from './IconMapper';

interface SidebarProps {
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

export function Sidebar({ mobileOpen, onCloseMobile }: SidebarProps) {
  const pathname = usePathname();
  const { user, isAuthenticatedSession, sessionLoading } = useUser();

  const visibleGroups = useMemo(() => {
    if (sessionLoading && !isAuthenticatedSession) {
      return getSidebarGroupsForRole('employee', user.employeeId);
    }
    return getSidebarGroupsForRole(user.role, user.employeeId);
  }, [sessionLoading, isAuthenticatedSession, user.role, user.employeeId]);

  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>(() => {
    const initial: Record<string, boolean> = {};
    for (const group of SIDEBAR_NAV_GROUPS) {
      initial[group.id] = Boolean(group.defaultOpen);
    }
    for (const group of visibleGroups) {
      initial[group.id] = Boolean(group.defaultOpen);
    }
    return initial;
  });

  const toggleGroup = (id: string) => {
    setOpenGroups((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const renderContent = () => (
    <div
      className="flex h-full w-64 flex-col select-none border-r"
      style={{
        backgroundColor: 'var(--bg-sidebar)',
        color: 'var(--text-sidebar)',
        borderColor: 'var(--border-sidebar)',
      }}
    >
      {/* Brand Wordmark */}
      <div
        className="flex items-center justify-between px-5 py-5 border-b"
        style={{ borderColor: 'var(--border-sidebar)' }}
      >
        <Link href="/" onClick={onCloseMobile} className="group flex items-center gap-3">
          <div
            className="flex h-9 w-9 items-center justify-center rounded-lg text-base font-bold tracking-tight transition-transform group-hover:scale-105"
            style={{
              backgroundColor: 'rgba(245, 130, 42, 0.16)',
              color: 'var(--primary)',
              border: '1px solid rgba(245, 130, 42, 0.38)',
            }}
          >
            A
          </div>
          <div>
            <div className="text-lg font-bold leading-none tracking-tight text-[var(--text-sidebar)]">
              AuraOS
            </div>
            <div className="mt-1 text-[10px] font-semibold uppercase tracking-[0.18em] text-[var(--primary)]">
              Aura Built
            </div>
          </div>
        </Link>

        <button
          type="button"
          onClick={onCloseMobile}
          aria-label="Close navigation menu"
          className="rounded-lg p-1 text-[var(--text-sidebar-muted)] hover:text-[var(--text-sidebar)] lg:hidden"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      {/* Navigation Groups */}
      <nav
        aria-label="Primary Workspace Navigation"
        className="flex-1 overflow-y-auto px-3 py-3 space-y-1"
      >
        {visibleGroups.map((group, idx) => {
          const hasActiveItem = group.items.some((item) => item.href === pathname);
          const isOpen = (openGroups[group.id] ?? Boolean(group.defaultOpen)) || hasActiveItem;

          return (
            <div
              key={group.id}
              className={idx > 0 ? 'border-t pt-2.5 mt-2' : 'pb-0.5'}
              style={idx > 0 ? { borderColor: 'var(--border-sidebar)' } : undefined}
            >
              <button
                type="button"
                onClick={() => toggleGroup(group.id)}
                aria-expanded={isOpen}
                className="flex w-full items-center justify-between rounded-md px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.14em] opacity-75 transition-colors hover:opacity-100 hover:bg-[var(--bg-sidebar-hover)]"
                style={{ color: 'var(--text-sidebar-muted)' }}
              >
                <span>{group.label}</span>
                {isOpen ? (
                  <ChevronDown className="h-3.5 w-3.5 opacity-70" aria-hidden="true" />
                ) : (
                  <ChevronRight className="h-3.5 w-3.5 opacity-70" aria-hidden="true" />
                )}
              </button>

              {isOpen && (
                <ul className="mt-1 space-y-0.5">
                  {group.items.map((item) => {
                    const isActive = pathname === item.href;
                    return (
                      <li key={item.id}>
                        <Link
                          href={item.href}
                          onClick={onCloseMobile}
                          aria-current={isActive ? 'page' : undefined}
                          className="group flex items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-[13px] font-medium leading-snug transition-colors hover:bg-[var(--bg-sidebar-hover)]"
                          style={{
                            backgroundColor: isActive
                              ? 'var(--bg-sidebar-active)'
                              : 'transparent',
                            color: isActive
                              ? 'var(--primary)'
                              : item.implemented
                              ? 'var(--text-sidebar)'
                              : 'var(--text-sidebar-muted)',
                            borderLeft: isActive
                              ? '2px solid var(--primary)'
                              : '2px solid transparent',
                          }}
                        >
                          <span className="flex items-center gap-2.5 min-w-0">
                            <NavIcon name={item.icon} className="h-4 w-4 shrink-0" />
                            <span>{item.label}</span>
                          </span>
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          );
        })}
      </nav>

      {/* Sidebar Footer */}
      <div
        className="border-t px-4 py-3 text-[11px]"
        style={{
          borderColor: 'var(--border-sidebar)',
          color: 'var(--text-sidebar-muted)',
        }}
      >
        <p className="font-semibold text-[var(--text-sidebar)]">AuraOS Enterprise</p>
        <p className="mt-0.5 truncate">Your Business. Your People. Your Operations.</p>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop Permanent Sidebar */}
      <aside className="hidden lg:block lg:shrink-0">{renderContent()}</aside>

      {/* Mobile Drawer Sidebar */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-black/60"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <div className="relative z-10 flex h-full">{renderContent()}</div>
        </div>
      )}
    </>
  );
}
