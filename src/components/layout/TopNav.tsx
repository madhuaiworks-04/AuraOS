'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import {
  Bell,
  Briefcase,
  Building,
  CheckCheck,
  ChevronDown,
  LogIn,
  LogOut,
  Menu,
  Moon,
  Search,
  Settings,
  Shield,
  Sun,
} from 'lucide-react';
import { useTheme } from '@/lib/theme/ThemeProvider';
import { useUser } from '@/lib/auth/UserContext';
import { DEV_FIXTURE_NOTIFICATIONS } from '@/lib/data/dev-fixtures';
import { NotificationItem, UserRole } from '@/types/aura';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { fetchJsonDedup } from '@/lib/client/fetch-dedup';

interface TopNavProps {
  onOpenMobileMenu: () => void;
  onOpenSearch: () => void;
}

export function TopNav({ onOpenMobileMenu, onOpenSearch }: TopNavProps) {
  const { theme, toggleTheme } = useTheme();
  const { user, isAuthenticatedSession, updateRole, updateWorkspace, logout } = useUser();

  const [notifications, setNotifications] = useState<NotificationItem[]>(
    DEV_FIXTURE_NOTIFICATIONS
  );
  const [notifOpen, setNotifOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);

  const notifRef = useRef<HTMLDivElement>(null);
  const profileRef = useRef<HTMLDivElement>(null);

  const unreadCount = notifications.filter((n) => !n.read).length;

  useEffect(() => {
    if (!isAuthenticatedSession) return;
    let active = true;
    fetchJsonDedup<{
      notifications?: Array<{
        id: string;
        title: string;
        message: string;
        category: string;
        priority?: string;
        isRead: boolean;
        createdAt: string;
        deepLink?: string;
      }>;
    }>('/api/notifications')
      .then((res) => {
        const d = res.data;
        if (!active || !res.ok || !d?.notifications) return;
        const mapped: NotificationItem[] = d.notifications.map((n) => {
            const cat = (n.category || '').toLowerCase();
            const status: NotificationItem['status'] =
              cat.includes('finance') || cat.includes('invoice') || cat.includes('payment')
                ? 'finance'
                : cat.includes('market') || cat.includes('social') || cat.includes('content')
                ? 'marketing'
                : n.priority === 'High' || n.priority === 'Urgent'
                ? 'overdue'
                : n.priority === 'Medium'
                ? 'pending'
                : 'info';
            return {
              id: n.id,
              title: n.title,
              description: n.message,
              status,
              timestamp: n.createdAt ? new Date(n.createdAt).toLocaleString('en-IN') : 'Recent',
              read: Boolean(n.isRead),
              href: n.deepLink || '/notifications',
            };
        });
        setNotifications(mapped);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [isAuthenticatedSession]);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (notifRef.current && !notifRef.current.contains(e.target as Node)) {
        setNotifOpen(false);
      }
      if (profileRef.current && !profileRef.current.contains(e.target as Node)) {
        setProfileOpen(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setNotifOpen(false);
        setProfileOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    window.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      window.removeEventListener('keydown', handleEsc);
    };
  }, []);

  const markAllRead = async () => {
    if (isAuthenticatedSession) {
      const res = await fetch('/api/notifications', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'mark_all_read' }),
      });
      if (!res.ok) return;
    }
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
  };

  const markOneRead = async (id: string) => {
    if (isAuthenticatedSession) {
      const res = await fetch('/api/notifications', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'mark_read', notificationId: id }),
      });
      if (!res.ok) return;
    }
    setNotifications((prev) =>
      prev.map((n) => (n.id === id ? { ...n, read: true } : n))
    );
  };

  return (
    <header
      className="sticky top-0 z-30 flex h-16 items-center justify-between gap-4 border-b border-[var(--border-subtle)] px-4 sm:px-6 backdrop-blur-md"
      style={{ backgroundColor: 'var(--bg-topbar)' }}
    >
      {/* Left: Mobile Menu + Global Search */}
      <div className="flex items-center gap-3 flex-1 min-w-0">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          aria-label="Open navigation menu"
          className="rounded-lg p-2 text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] lg:hidden"
        >
          <Menu className="h-5 w-5" />
        </button>

        <button
          type="button"
          onClick={onOpenSearch}
          className="flex min-w-0 flex-1 max-w-md items-center justify-between gap-2 overflow-hidden rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 py-2 text-left text-sm text-[var(--text-muted)] transition-colors hover:border-[var(--border-strong)]"
        >
          <span className="flex min-w-0 items-center gap-2">
            <Search className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span className="truncate">Search AuraOS...</span>
          </span>
          <kbd className="hidden sm:inline-flex items-center gap-0.5 rounded border border-[var(--border-subtle)] bg-[var(--bg-card-subtle)] px-1.5 py-0.5 text-[10px] font-semibold text-[var(--text-muted)]">
            Ctrl + K
          </kbd>
        </button>
      </div>

      {/* Right: Theme Switcher, Notifications, Profile & Workspace */}
      <div className="flex shrink-0 items-center gap-2 sm:gap-3">
        {/* Theme Switcher */}
        <button
          type="button"
          onClick={toggleTheme}
          aria-label={`Switch to ${theme === 'light' ? 'dark' : 'light'} mode`}
          title={`Switch to ${theme === 'light' ? 'dark' : 'light'} mode`}
          className="flex h-9 w-9 items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-hover)]"
        >
          {theme === 'light' ? (
            <Moon className="h-4 w-4" aria-hidden="true" />
          ) : (
            <Sun className="h-4 w-4 text-[var(--aura-champagne-gold)]" aria-hidden="true" />
          )}
        </button>

        {/* Notifications Dropdown */}
        <div className="relative" ref={notifRef}>
          <button
            type="button"
            onClick={() => {
              setNotifOpen((o) => !o);
              setProfileOpen(false);
            }}
            aria-label="Open notifications"
            aria-expanded={notifOpen}
            className="relative flex h-9 w-9 items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-hover)]"
          >
            <Bell className="h-4 w-4" aria-hidden="true" />
            {unreadCount > 0 && (
              <span
                className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full px-1 text-[10px] font-bold text-white"
                style={{ backgroundColor: 'var(--status-overdue)' }}
              >
                {unreadCount}
              </span>
            )}
          </button>

          {notifOpen && (
            <div
              role="menu"
              aria-label="Notifications"
              className="absolute right-0 mt-2 w-80 sm:w-96 overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] shadow-2xl"
            >
              <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-4 py-3">
                <div>
                  <p className="text-sm font-semibold text-[var(--text-primary)]">
                    Notifications
                  </p>
                  <p className="text-[11px] text-[var(--text-muted)]">
                    {unreadCount} unread alert{unreadCount === 1 ? '' : 's'}
                  </p>
                </div>
                {unreadCount > 0 && (
                  <button
                    type="button"
                    onClick={markAllRead}
                    className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium text-[var(--accent-highlight)] hover:bg-[var(--bg-hover)]"
                  >
                    <CheckCheck className="h-3.5 w-3.5" />
                    Mark all read
                  </button>
                )}
              </div>

              <ul className="max-h-80 divide-y divide-[var(--border-subtle)] overflow-y-auto">
                {notifications.map((n) => (
                  <li key={n.id}>
                    <Link
                      href={n.href}
                      onClick={() => {
                        markOneRead(n.id);
                        setNotifOpen(false);
                      }}
                      className={`block px-4 py-3 transition-colors hover:bg-[var(--bg-hover)] ${
                        !n.read ? 'bg-[var(--bg-card-subtle)]' : ''
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <StatusBadge status={n.status} size="sm" />
                        <span className="text-[11px] text-[var(--text-muted)]">
                          {n.timestamp}
                        </span>
                      </div>
                      <p className="mt-1.5 text-xs font-semibold text-[var(--text-primary)]">
                        {n.title}
                      </p>
                      <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                        {n.description}
                      </p>
                    </Link>
                  </li>
                ))}
              </ul>

              <div className="border-t border-[var(--border-subtle)] bg-[var(--bg-card-subtle)] px-4 py-2.5 text-center">
                <Link
                  href="/notifications"
                  onClick={() => setNotifOpen(false)}
                  className="text-xs font-medium text-[var(--accent-highlight)] hover:underline"
                >
                  Open Notification Center
                </Link>
              </div>
            </div>
          )}
        </div>

        {/* User Profile & Workspace Controls */}
        <div className="relative" ref={profileRef}>
          <button
            type="button"
            onClick={() => {
              setProfileOpen((o) => !o);
              setNotifOpen(false);
            }}
            aria-expanded={profileOpen}
            aria-label="Account and workspace controls"
            className="flex items-center gap-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] py-1.5 pl-2 pr-2.5 transition-colors hover:bg-[var(--bg-hover)]"
          >
            <div
              className="flex h-7 w-7 items-center justify-center rounded-lg text-xs font-bold"
              style={{
                backgroundColor: 'var(--aura-vampire-black)',
                color: 'var(--aura-champagne-gold)',
              }}
            >
              {user.avatarInitials}
            </div>
            <div className="hidden md:block text-left">
              <p className="text-xs font-semibold leading-none text-[var(--text-primary)]">
                {user.name}
              </p>
              <p className="mt-0.5 text-[10px] leading-none text-[var(--text-muted)]">
                {user.workspaceName}
              </p>
            </div>
            <ChevronDown className="h-3.5 w-3.5 text-[var(--text-muted)]" />
          </button>

          {profileOpen && (
            <div
              role="menu"
              aria-label="Workspace and profile menu"
              className="absolute right-0 mt-2 w-72 overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] shadow-2xl"
            >
              <div className="border-b border-[var(--border-subtle)] px-4 py-3">
                <p className="text-sm font-semibold text-[var(--text-primary)]">
                  {user.name}
                </p>
                <p className="text-xs text-[var(--text-muted)]">{user.email}</p>
                <p className="mt-1 text-[11px] font-medium text-[var(--accent-highlight)]">
                  {user.roleTitle}
                </p>
              </div>

              {/* Workspace Switcher */}
              <div className="border-b border-[var(--border-subtle)] px-4 py-3">
                <label className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                  <Building className="h-3 w-3" />
                  Active Workspace
                </label>
                <select
                  value={user.workspaceName}
                  onChange={(e) => updateWorkspace(e.target.value)}
                  aria-label="Select active workspace"
                  className="mt-1.5 w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-input)] px-2.5 py-1.5 text-xs text-[var(--text-primary)]"
                >
                  <option value="Aura Built — HQ">Aura Built — HQ</option>
                  <option value="Aura Built — Production">Aura Built — Production</option>
                  <option value="Aura Built — AI Lab">Aura Built — AI Lab</option>
                </select>
              </div>

              {/* Role Access Preview */}
              <div className="border-b border-[var(--border-subtle)] px-4 py-3">
                <label className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                  <Shield className="h-3 w-3" />
                  Access Role (Payroll Guardrail)
                </label>
                <select
                  value={user.role}
                  onChange={(e) => updateRole(e.target.value as UserRole)}
                  aria-label="Select access role"
                  className="mt-1.5 w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-input)] px-2.5 py-1.5 text-xs text-[var(--text-primary)]"
                >
                  <option value="super_admin">Super Admin (Full Access)</option>
                  <option value="admin">Admin (Org-Wide)</option>
                  <option value="manager">Manager (Team-Scoped)</option>
                  <option value="team_lead">Team Lead (Team View)</option>
                  <option value="employee">Employee (Self Workspace)</option>
                  <option value="freelancer">Freelancer (Scoped)</option>
                </select>
              </div>

              <div className="p-2 space-y-0.5">
                <Link
                  href="/my-workspace"
                  onClick={() => setProfileOpen(false)}
                  className="flex items-center gap-2 rounded-lg px-3 py-2 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
                >
                  <Briefcase className="h-4 w-4 text-[var(--text-muted)]" />
                  My Workspace
                </Link>
                <Link
                  href="/admin/settings"
                  onClick={() => setProfileOpen(false)}
                  className="flex items-center gap-2 rounded-lg px-3 py-2 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
                >
                  <Settings className="h-4 w-4 text-[var(--text-muted)]" />
                  Workspace &amp; System Settings
                </Link>
                {isAuthenticatedSession ? (
                  <button
                    type="button"
                    onClick={async () => {
                      await logout();
                      setProfileOpen(false);
                    }}
                    className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-xs font-medium text-[var(--status-overdue)] hover:bg-[var(--bg-hover)]"
                  >
                    <LogOut className="h-4 w-4" />
                    Sign Out
                  </button>
                ) : (
                  <Link
                    href="/login"
                    onClick={() => setProfileOpen(false)}
                    className="flex items-center gap-2 rounded-lg px-3 py-2 text-xs font-medium text-[var(--accent-highlight)] hover:bg-[var(--bg-hover)]"
                  >
                    <LogIn className="h-4 w-4" />
                    Employee Sign In
                  </Link>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
