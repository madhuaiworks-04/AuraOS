'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowRight, Search, X } from 'lucide-react';
import { getSidebarGroupsForRole } from '@/lib/navigation/sidebar-config';
import { DEV_FIXTURE_PROJECTS, DEV_FIXTURE_TASKS } from '@/lib/data/dev-fixtures';
import { useUser } from '@/lib/auth/UserContext';

interface GlobalSearchModalProps {
  open: boolean;
  onClose: () => void;
}

interface SearchResult {
  id: string;
  title: string;
  subtitle: string;
  category: string;
  href: string;
}

export function GlobalSearchModal({ open, onClose }: GlobalSearchModalProps) {
  const { user, isAuthenticatedSession } = useUser();
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const [liveProjects, setLiveProjects] = useState<Array<{ id: string; projectCode: string; name: string; status: string }>>([]);
  const [liveTasks, setLiveTasks] = useState<Array<{ id: string; title: string; status: string }>>([]);
  const router = useRouter();

  useEffect(() => {
    if (!open) {
      setQuery('');
      setActiveIndex(0);
      return;
    }
    if (!isAuthenticatedSession) return;
    let active = true;
    Promise.all([
      fetch('/api/projects', { cache: 'no-store' }),
      fetch('/api/tasks', { cache: 'no-store' }),
    ])
      .then(async ([pRes, tRes]) => {
        if (!active) return;
        if (pRes.ok) {
          const pData = (await pRes.json()) as {
            projects?: Array<{ id: string; projectCode: string; name: string; status: string }>;
          };
          setLiveProjects(pData.projects ?? []);
        }
        if (tRes.ok) {
          const tData = (await tRes.json()) as {
            tasks?: Array<{ id: string; title: string; status: string }>;
          };
          setLiveTasks(tData.tasks ?? []);
        }
      })
      .catch(() => {
        // Keep current search results on transient failure
      });
    return () => {
      active = false;
    };
  }, [open, isAuthenticatedSession]);

  const allItems: SearchResult[] = useMemo(() => {
    const navGroups = getSidebarGroupsForRole(user.role, user.employeeId);
    const navItems: SearchResult[] = navGroups.flatMap((group) =>
      group.items.map((item) => ({
        id: `nav-${item.id}`,
        title: item.label,
        subtitle: item.implemented ? `${group.label} · Active Module` : `${group.label} · Planned`,
        category: 'Module',
        href: item.href,
      }))
    );

    const projectItems: SearchResult[] = isAuthenticatedSession
      ? liveProjects.map((p) => ({
          id: `proj-${p.id}`,
          title: `${p.projectCode} — ${p.name}`,
          subtitle: p.status,
          category: 'Project',
          href: `/projects/${p.id}`,
        }))
      : DEV_FIXTURE_PROJECTS.map((p) => ({
          id: `proj-${p.id}`,
          title: `${p.code} — ${p.name}`,
          subtitle: `${p.clientName} · ${p.status}`,
          category: 'Project (Sample)',
          href: '/projects',
        }));

    const taskItems: SearchResult[] = isAuthenticatedSession
      ? liveTasks.map((t) => ({
          id: `task-${t.id}`,
          title: t.title,
          subtitle: t.status,
          category: 'Task',
          href: `/operations/tasks?status=${encodeURIComponent(t.status)}`,
        }))
      : DEV_FIXTURE_TASKS.map((t) => ({
          id: `task-${t.id}`,
          title: t.title,
          subtitle: `${t.projectCode} · ${t.status}`,
          category: 'Task (Sample)',
          href: `/operations/tasks?status=${encodeURIComponent(t.status)}`,
        }));

    return [...navItems, ...projectItems, ...taskItems];
  }, [isAuthenticatedSession, liveProjects, liveTasks, user.role, user.employeeId]);

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return allItems.slice(0, 10);
    return allItems
      .filter(
        (item) =>
          item.title.toLowerCase().includes(q) ||
          item.subtitle.toLowerCase().includes(q) ||
          item.category.toLowerCase().includes(q)
      )
      .slice(0, 12);
  }, [query, allItems]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        setActiveIndex((prev) => (results.length ? (prev + 1) % results.length : 0));
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setActiveIndex((prev) =>
          results.length ? (prev - 1 + results.length) % results.length : 0
        );
      } else if (e.key === 'Enter' && results[activeIndex]) {
        e.preventDefault();
        router.push(results[activeIndex].href);
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, results, activeIndex, router, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/55 px-4 pt-20 backdrop-blur-[1px]"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Global Search"
    >
      <div
        className="w-full max-w-xl overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-3 border-b border-[var(--border-subtle)] px-4 py-3.5">
          <Search className="h-4 w-4 text-[var(--text-muted)]" aria-hidden="true" />
          <input
            type="text"
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search modules, projects, tasks, or pages..."
            aria-label="Search AuraOS"
            className="w-full bg-transparent text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none"
          />
          <button
            type="button"
            onClick={onClose}
            aria-label="Close search"
            className="rounded-md p-1 text-[var(--text-muted)] hover:bg-[var(--bg-hover)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="max-h-80 overflow-y-auto p-2">
          {results.length === 0 ? (
            <div className="py-10 text-center text-sm text-[var(--text-muted)]">
              No matching modules or records found for &ldquo;{query}&rdquo;.
            </div>
          ) : (
            <ul className="space-y-1">
              {results.map((item, idx) => {
                const selected = idx === activeIndex;
                return (
                  <li key={item.id}>
                    <button
                      type="button"
                      onClick={() => {
                        router.push(item.href);
                        onClose();
                      }}
                      onMouseEnter={() => setActiveIndex(idx)}
                      className={`flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-left transition-colors ${
                        selected ? 'bg-[var(--bg-hover)]' : ''
                      }`}
                    >
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-[var(--text-primary)]">
                          {item.title}
                        </p>
                        <p className="truncate text-xs text-[var(--text-muted)]">
                          {item.subtitle}
                        </p>
                      </div>
                      <div className="ml-3 flex items-center gap-2 shrink-0">
                        <span className="rounded-md border border-[var(--border-subtle)] px-2 py-0.5 text-[10px] font-medium text-[var(--text-muted)]">
                          {item.category}
                        </span>
                        <ArrowRight className="h-3.5 w-3.5 text-[var(--text-muted)]" />
                      </div>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        <div className="flex items-center justify-between border-t border-[var(--border-subtle)] bg-[var(--bg-card-subtle)] px-4 py-2 text-[11px] text-[var(--text-muted)]">
          <span>Use ↑ ↓ to navigate · Enter to open</span>
          <span>Esc to close</span>
        </div>
      </div>
    </div>
  );
}
