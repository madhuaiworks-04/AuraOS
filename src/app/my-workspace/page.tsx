'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  ArrowUpRight,
  Bell,
  Calendar,
  CheckCircle2,
  Clock,
  FileText,
  LogIn,
  LogOut,
} from 'lucide-react';
import { useUser } from '@/lib/auth/UserContext';
import { AuthRequiredState } from '@/components/ui/AuthRequiredState';
import {
  AttendanceRecord,
  DailyWorkReport,
  LeaveRequestRecord,
  NotificationItem,
  ScheduleEvent,
} from '@/types/aura';
import { StatusBadge } from '@/components/ui/StatusBadge';

export default function MyWorkspacePage() {
  const { user, isAuthenticatedSession } = useUser();
  const employeeId = user.employeeId || user.id;

  const [attendance, setAttendance] = useState<AttendanceRecord[]>([]);
  const [leaveRequests, setLeaveRequests] = useState<LeaveRequestRecord[]>([]);
  const [reports, setReports] = useState<DailyWorkReport[]>([]);
  const [myTasks, setMyTasks] = useState<{ id: string; status: string; dueDate?: string }[]>([]);
  const [mySchedule, setMySchedule] = useState<ScheduleEvent[]>([]);
  const [myNotifications, setMyNotifications] = useState<NotificationItem[]>([]);
  const [reportSummary, setReportSummary] = useState('');
  const [reportBlockers, setReportBlockers] = useState('');
  const [submittingReport, setSubmittingReport] = useState(false);

  const loadWorkspace = useCallback(async () => {
    if (!isAuthenticatedSession) return;
    const todayIso = new Date().toISOString().slice(0, 10);
    const [attRes, lvRes, repRes, taskRes, slotRes, visitRes, notifRes] = await Promise.all([
      fetch(`/api/attendance?employeeId=${encodeURIComponent(employeeId)}`, {
        cache: 'no-store',
      }),
      fetch('/api/leave', { cache: 'no-store' }),
      fetch('/api/reports', { cache: 'no-store' }),
      fetch('/api/tasks', { cache: 'no-store' }),
      fetch('/api/time-slots', { cache: 'no-store' }),
      fetch('/api/site-visits', { cache: 'no-store' }),
      fetch('/api/notifications', { cache: 'no-store' }),
    ]);

    if (attRes.ok) {
      const data = (await attRes.json()) as { records: AttendanceRecord[] };
      setAttendance(data.records.filter((r) => r.employeeId === employeeId));
    }
    if (lvRes.ok) {
      const data = (await lvRes.json()) as { leaveRequests: LeaveRequestRecord[] };
      setLeaveRequests(data.leaveRequests.filter((l) => l.employeeId === employeeId));
    }
    if (repRes.ok) {
      const data = (await repRes.json()) as { reports: DailyWorkReport[] };
      setReports(data.reports.filter((r) => r.employeeId === employeeId));
    }
    if (taskRes.ok) {
      const td = await taskRes.json();
      const allTasks = td.tasks || [];
      setMyTasks(
        allTasks.filter(
          (t: { assignedToId?: string; assignedToIds?: string[] }) =>
            t.assignedToId === employeeId ||
            (Array.isArray(t.assignedToIds) && t.assignedToIds.includes(employeeId))
        )
      );
    }

    const sched: ScheduleEvent[] = [];
    if (slotRes.ok) {
      const sd = await slotRes.json();
      for (const s of (sd.timeSlots || []).filter(
        (ts: { employeeId?: string; slotDate?: string }) =>
          ts.employeeId === employeeId && ts.slotDate === todayIso
      )) {
        sched.push({
          id: `slot-${s.id}`,
          title: s.activityDescription || s.taskTitle || 'Work Slot',
          category: 'Employee Schedule',
          timeRange: `${s.startTime || ''} – ${s.endTime || ''}`,
          locationOrLink: s.projectName || 'AuraOS Workspace',
          participants: [user.name],
          status: 'info',
          href: '/operations/time-slots',
          notes: s.status || '',
          isFixture: false,
        });
      }
    }
    if (visitRes.ok) {
      const vd = await visitRes.json();
      for (const v of (vd.visits || []).filter(
        (sv: { assignedToId?: string; visitDate?: string }) =>
          sv.assignedToId === employeeId && sv.visitDate === todayIso
      )) {
        sched.push({
          id: `visit-${v.id}`,
          title: v.title || 'Site Visit',
          category: 'Site Visit',
          timeRange: `${v.startTime || ''} – ${v.endTime || ''}`,
          locationOrLink: v.location || 'On-Site',
          participants: [user.name],
          status: 'pending',
          href: '/operations/site-visits',
          notes: v.purpose || '',
          isFixture: false,
        });
      }
    }
    setMySchedule(sched);

    if (notifRes.ok) {
      const nd = await notifRes.json();
      const mapped: NotificationItem[] = (nd.notifications || []).slice(0, 6).map(
        (n: {
          id: string;
          title: string;
          message: string;
          category?: string;
          priority?: string;
          isRead?: boolean;
          createdAt?: string;
          deepLink?: string;
        }) => {
          const cat = (n.category || '').toLowerCase();
          const status: NotificationItem['status'] =
            cat.includes('finance') || cat.includes('payment')
              ? 'finance'
              : cat.includes('market')
              ? 'marketing'
              : n.priority === 'High' || n.priority === 'Urgent'
              ? 'overdue'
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
        }
      );
      setMyNotifications(mapped);
    }
  }, [employeeId, isAuthenticatedSession, user.name]);

  useEffect(() => {
    loadWorkspace();
  }, [loadWorkspace]);

  const today = new Date().toISOString().slice(0, 10);
  const todayAtt = attendance.find((a) => a.date === today);

  const handleCheckIn = async () => {
    await fetch('/api/attendance', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'check_in',
        location: 'My Workspace',
        status: 'Present',
      }),
    });
    loadWorkspace();
  };

  const handleCheckOut = async () => {
    await fetch('/api/attendance', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'check_out' }),
    });
    loadWorkspace();
  };

  const handleSubmitReport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reportSummary.trim()) return;
    setSubmittingReport(true);
    await fetch('/api/reports', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'submit',
        summary: reportSummary,
        blockers: reportBlockers,
      }),
    });
    setReportSummary('');
    setReportBlockers('');
    setSubmittingReport(false);
    loadWorkspace();
  };

  const formattedDate = useMemo(
    () =>
      new Intl.DateTimeFormat('en-US', {
        weekday: 'long',
        month: 'long',
        day: 'numeric',
        year: 'numeric',
      }).format(new Date()),
    []
  );

  const pendingTasks = myTasks.filter(
    (t) => t.status === 'Backlog' || t.status === 'To Do'
  ).length;
  const inProgressTasks = myTasks.filter(
    (t) => t.status === 'In Progress' || t.status === 'In Review'
  ).length;
  const completedTasks = myTasks.filter((t) => t.status === 'Completed').length;
  const overdueTasks = myTasks.filter(
    (t) => t.status === 'Blocked' || (t.status !== 'Completed' && t.dueDate && t.dueDate < today)
  ).length;

  const approvedLeave = leaveRequests.filter((l) => l.status === 'Approved').length;
  const pendingLeave = leaveRequests.filter((l) => l.status === 'Pending').length;
  const rejectedLeave = leaveRequests.filter((l) => l.status === 'Rejected').length;

  if (!isAuthenticatedSession) return <AuthRequiredState />;

  return (
    <div className="space-y-6 pb-8">
      {/* Welcome Section */}
      <section
        className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-6"
        style={{ boxShadow: 'var(--shadow-card)' }}
      >
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--text-muted)]">
              <Calendar className="h-3.5 w-3.5 text-[var(--accent-highlight)]" />
              {formattedDate} · {user.roleTitle}
            </p>
            <h1 className="font-brand mt-2 text-3xl text-[var(--text-primary)]">
              Welcome, {user.name}
            </h1>
            <p className="mt-1 text-sm text-[var(--text-secondary)]">
              Your personal workspace — isolated to your own attendance, tasks, leave, and daily reports.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {!todayAtt?.checkInAt ? (
              <button
                type="button"
                onClick={handleCheckIn}
                className="inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-medium text-white"
                style={{ backgroundColor: 'var(--accent-primary)' }}
              >
                <LogIn className="h-3.5 w-3.5" />
                Check In
              </button>
            ) : !todayAtt?.checkOutAt ? (
              <button
                type="button"
                onClick={handleCheckOut}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--accent-highlight)] bg-[var(--bg-card-subtle)] px-4 py-2 text-xs font-medium text-[var(--text-primary)]"
              >
                <LogOut className="h-3.5 w-3.5" />
                Check Out
              </button>
            ) : (
              <StatusBadge status="success" label="Completed Shift Today" />
            )}
          </div>
        </div>
      </section>

      {/* Row 1: My Attendance & My Tasks */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* My Attendance */}
        <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-6">
          <div className="flex items-center justify-between">
            <h2 className="font-brand text-xl text-[var(--text-primary)]">My Attendance</h2>
            <Link
              href="/people/attendance"
              className="inline-flex items-center gap-1 text-xs font-medium text-[var(--accent-highlight)] hover:underline"
            >
              Attendance Portal
              <ArrowUpRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card-subtle)] p-3">
              <p className="text-[11px] text-[var(--text-muted)]">Today Status</p>
              <p className="mt-1 text-sm font-semibold text-[var(--text-primary)]">
                {todayAtt?.status ?? 'Not Checked In'}
              </p>
            </div>
            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card-subtle)] p-3">
              <p className="text-[11px] text-[var(--text-muted)]">Check In</p>
              <p className="mt-1 text-sm font-semibold text-[var(--text-primary)]">
                {todayAtt?.checkInAt
                  ? new Date(todayAtt.checkInAt).toLocaleTimeString([], {
                      hour: '2-digit',
                      minute: '2-digit',
                    })
                  : '—'}
              </p>
            </div>
            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card-subtle)] p-3">
              <p className="text-[11px] text-[var(--text-muted)]">Working Hours</p>
              <p className="mt-1 text-sm font-semibold text-[var(--text-primary)]">
                {todayAtt && todayAtt.totalMinutes > 0
                  ? `${Math.floor(todayAtt.totalMinutes / 60)}h ${todayAtt.totalMinutes % 60}m`
                  : 'Active'}
              </p>
            </div>
            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card-subtle)] p-3">
              <p className="text-[11px] text-[var(--text-muted)]">Monthly Logs</p>
              <p className="mt-1 text-sm font-semibold text-[var(--text-primary)]">
                {attendance.length}
              </p>
            </div>
          </div>
        </section>

        {/* My Tasks */}
        <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-6">
          <div className="flex items-center justify-between">
            <h2 className="font-brand text-xl text-[var(--text-primary)]">My Tasks</h2>
            <Link
              href="/operations/tasks"
              className="inline-flex items-center gap-1 text-xs font-medium text-[var(--accent-highlight)] hover:underline"
            >
              View Queue
              <ArrowUpRight className="h-3.5 w-3.5" />
            </Link>
          </div>
          <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
            {[
              { label: 'Pending', count: pendingTasks, href: '/operations/tasks?status=Not%20Started' },
              { label: 'In Progress', count: inProgressTasks, href: '/operations/tasks?status=In%20Progress' },
              { label: 'Completed', count: completedTasks, href: '/operations/tasks?status=Completed' },
              { label: 'Overdue', count: overdueTasks, href: '/operations/tasks?status=Overdue' },
            ].map((item) => (
              <Link
                key={item.label}
                href={item.href}
                className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card-subtle)] p-3 hover:border-[var(--accent-highlight)]"
              >
                <p className="text-[11px] text-[var(--text-muted)]">{item.label}</p>
                <p className="mt-1 text-xl font-bold text-[var(--text-primary)]">
                  {item.count}
                </p>
              </Link>
            ))}
          </div>
        </section>
      </div>

      {/* Row 2: My Schedule & My Leave */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* My Schedule */}
        <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-6">
          <h2 className="font-brand text-xl text-[var(--text-primary)]">My Schedule</h2>
          <div className="mt-4 space-y-2.5">
            {mySchedule.length === 0 ? (
              <p className="text-xs text-[var(--text-muted)]">
                No schedule blocks or site visits assigned for today.
              </p>
            ) : (
              mySchedule.map((ev) => (
                <Link
                  key={ev.id}
                  href={ev.href}
                  className="flex items-center justify-between rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card-subtle)] px-4 py-3 text-xs hover:border-[var(--accent-highlight)]"
                >
                  <div>
                    <p className="font-semibold text-[var(--text-primary)]">{ev.title}</p>
                    <p className="text-[var(--text-muted)]">
                      <Clock className="mr-1 inline h-3 w-3" />
                      {ev.timeRange} · {ev.locationOrLink}
                    </p>
                  </div>
                  <StatusBadge status={ev.status} label={ev.category} />
                </Link>
              ))
            )}
          </div>
        </section>

        {/* My Leave */}
        <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-6">
          <div className="flex items-center justify-between">
            <h2 className="font-brand text-xl text-[var(--text-primary)]">My Leave</h2>
            <Link
              href="/people/leave"
              className="inline-flex items-center gap-1 text-xs font-medium text-[var(--accent-highlight)] hover:underline"
            >
              Apply / Manage Leave
              <ArrowUpRight className="h-3.5 w-3.5" />
            </Link>
          </div>
          <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card-subtle)] p-3">
              <p className="text-[11px] text-[var(--text-muted)]">Applied</p>
              <p className="mt-1 text-xl font-bold text-[var(--text-primary)]">
                {pendingLeave}
              </p>
            </div>
            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card-subtle)] p-3">
              <p className="text-[11px] text-[var(--text-muted)]">Approved</p>
              <p className="mt-1 text-xl font-bold text-[var(--text-primary)]">
                {approvedLeave}
              </p>
            </div>
            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card-subtle)] p-3">
              <p className="text-[11px] text-[var(--text-muted)]">Rejected</p>
              <p className="mt-1 text-xl font-bold text-[var(--text-primary)]">
                {rejectedLeave}
              </p>
            </div>
            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card-subtle)] p-3">
              <p className="text-[11px] text-[var(--text-muted)]">Total Requests</p>
              <p className="mt-1 text-xl font-bold text-[var(--text-primary)]">
                {leaveRequests.length}
              </p>
            </div>
          </div>
        </section>
      </div>

      {/* Row 3: My Work Reports & Personal Notifications */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* My Work Reports */}
        <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-6">
          <div className="flex items-center gap-2">
            <FileText className="h-4 w-4 text-[var(--accent-highlight)]" />
            <h2 className="font-brand text-xl text-[var(--text-primary)]">
              My Work Reports
            </h2>
          </div>

          <form onSubmit={handleSubmitReport} className="mt-4 space-y-3">
            <textarea
              required
              rows={2}
              value={reportSummary}
              onChange={(e) => setReportSummary(e.target.value)}
              placeholder="Summarize today's completed work..."
              className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 py-2 text-xs text-[var(--text-primary)]"
            />
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={reportBlockers}
                onChange={(e) => setReportBlockers(e.target.value)}
                placeholder="Any blockers? (optional)"
                className="flex-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 py-2 text-xs text-[var(--text-primary)]"
              />
              <button
                type="submit"
                disabled={submittingReport}
                className="rounded-xl px-4 py-2 text-xs font-medium text-white disabled:opacity-50"
                style={{ backgroundColor: 'var(--accent-primary)' }}
              >
                {submittingReport ? 'Submitting...' : 'Submit Report'}
              </button>
            </div>
          </form>

          <div className="mt-4 space-y-2">
            {reports.map((rep) => (
              <div
                key={rep.id}
                className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card-subtle)] p-3 text-xs"
              >
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-[var(--text-primary)]">
                    {rep.reportDate}
                  </span>
                  <CheckCircle2 className="h-3.5 w-3.5" style={{ color: 'var(--status-success)' }} />
                </div>
                <p className="mt-1 text-[var(--text-secondary)]">{rep.summary}</p>
                {rep.managerFeedback && (
                  <p className="mt-1 text-[var(--accent-highlight)]">
                    Manager feedback ({rep.feedbackBy}): {rep.managerFeedback}
                  </p>
                )}
              </div>
            ))}
          </div>
        </section>

        {/* Personal Notifications */}
        <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-6">
          <div className="flex items-center gap-2">
            <Bell className="h-4 w-4 text-[var(--accent-highlight)]" />
            <h2 className="font-brand text-xl text-[var(--text-primary)]">
              My Notifications
            </h2>
          </div>
          <div className="mt-4 space-y-2.5">
            {myNotifications.length === 0 ? (
              <p className="text-xs text-[var(--text-muted)]">
                No personal notifications right now.
              </p>
            ) : (
              myNotifications.map((n) => (
                <Link
                  key={n.id}
                  href={n.href}
                  className="block rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card-subtle)] p-3.5 text-xs hover:border-[var(--accent-highlight)]"
                >
                  <div className="flex items-center justify-between">
                    <StatusBadge status={n.status} />
                    <span className="text-[var(--text-muted)]">{n.timestamp}</span>
                  </div>
                  <p className="mt-1.5 font-semibold text-[var(--text-primary)]">{n.title}</p>
                  <p className="mt-0.5 text-[var(--text-muted)]">{n.description}</p>
                </Link>
              ))
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
