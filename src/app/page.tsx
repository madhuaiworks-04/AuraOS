'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { WelcomeHeader, QuickActionType } from '@/components/dashboard/WelcomeHeader';
import { KpiGrid } from '@/components/dashboard/KpiGrid';
import { ProjectAndTaskOverview } from '@/components/dashboard/ProjectAndTaskOverview';
import { ScheduleAndActivity } from '@/components/dashboard/ScheduleAndActivity';
import {
  FinanceAndPayrollRow,
  DashboardFinanceSummary,
} from '@/components/dashboard/FinanceAndPayrollRow';
import { SocialMediaOverviewCard } from '@/components/dashboard/SocialMediaOverviewCard';
import { OperationsMetricsStrip } from '@/components/dashboard/OperationsMetricsStrip';
import { QuickActionModal } from '@/components/dashboard/QuickActionModal';
import {
  DetailSlideOver,
  SlideOverDetailData,
} from '@/components/ui/DetailSlideOver';
import { DevFixtureBadge, StatusBadge } from '@/components/ui/StatusBadge';
import { useUser } from '@/lib/auth/UserContext';
import { isAdminOrSuper } from '@/lib/auth/rbac';
import { fetchJsonDedup } from '@/lib/client/fetch-dedup';
import {
  DEV_FIXTURE_ACTIVITY,
  DEV_FIXTURE_EMPLOYEES,
  DEV_FIXTURE_PROJECTS,
  DEV_FIXTURE_SCHEDULE,
  DEV_FIXTURE_SOCIAL_METRICS,
  DEV_FIXTURE_TASKS,
  EMPTY_PAYMENT_REMINDERS,
  EMPTY_PAYROLL_SUMMARY,
} from '@/lib/data/dev-fixtures';
import { formatINR } from '@/lib/format/currency';
import {
  ActivityItem,
  KpiMetric,
  PaymentReminderRecord,
  PayrollSummary,
  ProjectRecord,
  ScheduleEvent,
  SocialMediaChannelMetrics,
  TaskRecord,
  WidgetStatus,
} from '@/types/aura';

export default function AdminDashboardPage() {
  const { user, isAuthenticatedSession } = useUser();

  const [tasks, setTasks] = useState<TaskRecord[]>(DEV_FIXTURE_TASKS);
  const [projects, setProjects] = useState<ProjectRecord[]>(DEV_FIXTURE_PROJECTS);
  const [schedule, setSchedule] = useState<ScheduleEvent[]>(DEV_FIXTURE_SCHEDULE);
  const [activity, setActivity] = useState<ActivityItem[]>(DEV_FIXTURE_ACTIVITY);
  const [reminders, setReminders] = useState<PaymentReminderRecord[]>(EMPTY_PAYMENT_REMINDERS);
  const [payrollSummary, setPayrollSummary] = useState<PayrollSummary>(EMPTY_PAYROLL_SUMMARY);
  const [financeSummary, setFinanceSummary] = useState<DashboardFinanceSummary | undefined>(undefined);
  const [socialChannels, setSocialChannels] = useState<SocialMediaChannelMetrics[]>(DEV_FIXTURE_SOCIAL_METRICS);
  const [kpiStatus, setKpiStatus] = useState<WidgetStatus>('success');
  const [projectsTasksStatus, setProjectsTasksStatus] = useState<WidgetStatus>('success');
  const [scheduleActivityStatus, setScheduleActivityStatus] = useState<WidgetStatus>('success');
  const [financeStatus, setFinanceStatus] = useState<WidgetStatus>('success');
  const [socialStatus, setSocialStatus] = useState<WidgetStatus>('success');
  const [opsLoaded, setOpsLoaded] = useState(false);
  const [scheduleLoaded, setScheduleLoaded] = useState(false);
  const [socialLoaded, setSocialLoaded] = useState(false);
  const [liveCounts, setLiveCounts] = useState<{
    loaded: boolean;
    activeEmployees: number;
    totalEmployees: number;
    activeClients: number;
    siteVisitsToday: number;
    monthlyRevenue: number | null;
    monthlyExpenses: number | null;
  }>({
    loaded: false,
    activeEmployees: DEV_FIXTURE_EMPLOYEES.filter((e) => e.status !== 'On Leave').length,
    totalEmployees: DEV_FIXTURE_EMPLOYEES.length,
    activeClients: 4,
    siteVisitsToday: DEV_FIXTURE_SCHEDULE.filter((s) => s.category === 'Site Visit').length,
    monthlyRevenue: null,
    monthlyExpenses: null,
  });
  const [quickAction, setQuickAction] = useState<QuickActionType | null>(null);
  const [slideOverData, setSlideOverData] = useState<SlideOverDetailData | null>(null);

  const fetchDedup = useCallback(async (url: string, bypassCache = false) => {
    const res = await fetchJsonDedup(url, { bypassCache });
    return {
      ok: res.ok,
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      json: async () => (res.data ?? {}) as any,
    };
  }, []);

  const loadOperationsAndProjects = useCallback(async (bypassCache = false) => {
    if (!isAuthenticatedSession) return;
    setKpiStatus('loading');
    setProjectsTasksStatus('loading');
    try {
      const today = new Date().toISOString().slice(0, 10);
      const [projRes, empRes, taskRes, cliRes, visitRes] = await Promise.all([
        fetchDedup('/api/projects', bypassCache),
        fetchDedup('/api/employees', bypassCache),
        fetchDedup('/api/tasks', bypassCache),
        fetchDedup('/api/clients', bypassCache),
        fetchDedup('/api/site-visits', bypassCache),
      ]);

      const anySuccess = projRes.ok || empRes.ok || taskRes.ok || cliRes.ok || visitRes.ok;
      if (!anySuccess) {
        setKpiStatus('error');
        setProjectsTasksStatus('error');
        return;
      }

      if (projRes.ok) {
        const pd = await projRes.json();
        const mappedProjects: ProjectRecord[] = (pd.projects || []).map(
          (p: {
            id: string;
            projectCode: string;
            name: string;
            clientName: string;
            status: string;
            progressPct?: number;
            deadline?: string;
            projectManagerName?: string;
            description?: string;
          }) => ({
            id: p.id,
            code: p.projectCode,
            name: p.name,
            clientName: p.clientName || 'Client',
            status:
              p.status === 'Completed'
                ? 'Completed'
                : p.status === 'On Hold'
                ? 'On Hold'
                : p.status === 'Review'
                ? 'Review'
                : p.status === 'In Progress'
                ? 'In Progress'
                : 'Not Started',
            progress: p.progressPct ?? 0,
            deadline: p.deadline || 'TBD',
            lead: p.projectManagerName || 'Assigned Lead',
            deliverablesCount: 0,
            completedDeliverables: 0,
            summary: p.description || '',
            recentActivity: [],
            isFixture: false,
          })
        );
        setProjects(mappedProjects);
      }

      if (taskRes.ok) {
        const td = await taskRes.json();
        const mappedTasks: TaskRecord[] = (td.tasks || []).map(
          (t: {
            id: string;
            title: string;
            projectName?: string;
            assignedToName?: string;
            status: string;
            priority: string;
            dueDate?: string;
            description?: string;
          }) => ({
            id: t.id,
            title: t.title,
            projectCode: 'OPS',
            projectName: t.projectName || 'AuraOS Operations',
            assignee: t.assignedToName || 'Unassigned',
            status:
              t.status === 'Completed'
                ? 'Completed'
                : t.status === 'Blocked'
                ? 'Overdue'
                : t.status === 'In Progress' || t.status === 'In Review'
                ? 'In Progress'
                : 'Not Started',
            priority: (t.priority as TaskRecord['priority']) || 'Medium',
            dueDate: t.dueDate || 'TBD',
            description: t.description || '',
            recentActivity: [],
            isFixture: false,
          })
        );
        setTasks(mappedTasks);
      }

      let activeEmployees = 0;
      let totalEmployees = 0;
      if (empRes.ok) {
        const ed = await empRes.json();
        const emps = ed.employees || [];
        totalEmployees = emps.length;
        activeEmployees = emps.filter(
          (e: { employmentStatus?: string }) => e.employmentStatus !== 'Archived'
        ).length;
      }

      let activeClients = 0;
      if (cliRes.ok) {
        const cd = await cliRes.json();
        activeClients = (cd.clients || []).filter(
          (c: { status?: string }) => c.status === 'Active'
        ).length;
      }

      let siteVisitsToday = 0;
      if (visitRes.ok) {
        const vd = await visitRes.json();
        siteVisitsToday = (vd.visits || []).filter(
          (v: { visitDate?: string }) => v.visitDate === today
        ).length;
      }

      setLiveCounts((prev) => ({
        ...prev,
        loaded: true,
        activeEmployees,
        totalEmployees,
        activeClients,
        siteVisitsToday,
      }));
      setOpsLoaded(true);
      setKpiStatus('success');
      setProjectsTasksStatus('success');
    } catch {
      setKpiStatus('error');
      setProjectsTasksStatus('error');
    }
  }, [isAuthenticatedSession, fetchDedup]);

  const loadScheduleAndActivity = useCallback(async (bypassCache = false) => {
    if (!isAuthenticatedSession) return;
    setScheduleActivityStatus('loading');
    try {
      const today = new Date().toISOString().slice(0, 10);
      const [visitRes, slotRes, mtgRes, notifRes] = await Promise.all([
        fetchDedup('/api/site-visits', bypassCache),
        fetchDedup('/api/time-slots', bypassCache),
        fetchDedup('/api/meetings', bypassCache),
        fetchDedup('/api/notifications', bypassCache),
      ]);

      if (!visitRes.ok && !slotRes.ok && !mtgRes.ok && !notifRes.ok) {
        setScheduleActivityStatus('error');
        return;
      }

      const todaySchedule: ScheduleEvent[] = [];
      if (visitRes.ok) {
        const vd = await visitRes.json();
        const todayVisits = (vd.visits || []).filter(
          (v: { visitDate?: string }) => v.visitDate === today
        );
        for (const v of todayVisits) {
          todaySchedule.push({
            id: `visit-${v.id}`,
            title: v.title || 'Site Visit',
            category: 'Site Visit',
            timeRange: `${v.startTime || '09:00'} – ${v.endTime || '11:00'}`,
            locationOrLink: v.location || 'On-Site',
            participants: [v.assignedToName || 'Field Lead', v.clientName || 'Client'].filter(Boolean),
            status: 'pending',
            href: '/operations/site-visits',
            notes: v.purpose || '',
            isFixture: false,
          });
        }
      }

      if (slotRes.ok) {
        const sd = await slotRes.json();
        for (const s of (sd.timeSlots || []).filter((ts: { slotDate?: string }) => ts.slotDate === today)) {
          todaySchedule.push({
            id: `slot-${s.id}`,
            title: s.activityDescription || s.taskTitle || 'Scheduled Work Block',
            category: 'Employee Schedule',
            timeRange: `${s.startTime || ''} – ${s.endTime || ''}`,
            locationOrLink: s.projectName || 'AuraOS Workspace',
            participants: [s.employeeName || 'Team Member'],
            status: 'info',
            href: '/operations/time-slots',
            notes: s.status || '',
            isFixture: false,
          });
        }
      }

      if (mtgRes.ok) {
        const md = await mtgRes.json();
        for (const m of (md.meetings || []).filter((mt: { meetingDate?: string }) => mt.meetingDate === today)) {
          todaySchedule.push({
            id: `mtg-${m.id}`,
            title: m.title || 'Client Meeting',
            category: 'Client Meeting',
            timeRange: m.meetingTime || 'Scheduled',
            locationOrLink: m.locationOrLink || 'Meeting Room / Link',
            participants: [m.clientName || 'Client'].filter(Boolean),
            status: 'marketing',
            href: '/clients/meetings',
            notes: m.notes || '',
            isFixture: false,
          });
        }
      }
      setSchedule(todaySchedule);

      if (notifRes.ok) {
        const nd = await notifRes.json();
        const mappedActivity: ActivityItem[] = (nd.notifications || []).slice(0, 6).map(
          (n: {
            id: string;
            category?: string;
            title: string;
            message: string;
            priority?: string;
            createdAt?: string;
            deepLink?: string;
          }) => {
            const cat = (n.category || '').toLowerCase();
            const category: ActivityItem['category'] = cat.includes('payment')
              ? 'Payment'
              : cat.includes('remind')
              ? 'Reminder'
              : cat.includes('approv')
              ? 'Approval'
              : cat.includes('visit')
              ? 'Site Visit'
              : cat.includes('publish') || cat.includes('content')
              ? 'Publishing'
              : cat.includes('project')
              ? 'Project'
              : 'Task';
            const status: ActivityItem['status'] =
              n.priority === 'High' || n.priority === 'Urgent'
                ? 'overdue'
                : n.priority === 'Medium'
                ? 'pending'
                : 'info';
            return {
              id: n.id,
              category,
              title: n.title,
              actor: n.category || 'Workspace',
              timestamp: n.createdAt ? new Date(n.createdAt).toLocaleString('en-IN') : 'Recent',
              status,
              href: n.deepLink || '/notifications',
              detailSummary: n.message,
              isFixture: false,
            };
          }
        );
        setActivity(mappedActivity);
      }

      setScheduleLoaded(true);
      setScheduleActivityStatus('success');
    } catch {
      setScheduleActivityStatus('error');
    }
  }, [isAuthenticatedSession, fetchDedup]);

  const loadFinanceAndPayroll = useCallback(async (bypassCache = false) => {
    if (!isAuthenticatedSession) return;
    if (!isAdminOrSuper(user.role)) {
      setFinanceStatus('success');
      return;
    }
    setFinanceStatus('loading');
    try {
      const today = new Date().toISOString().slice(0, 10);
      const nextWeek = new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10);
      const [intelRes, invRes, remRes, payrollRes, reimRes] = await Promise.all([
        fetchDedup('/api/finance/intelligence?preset=this_month', bypassCache),
        fetchDedup('/api/invoices', bypassCache),
        fetchDedup('/api/reminders', bypassCache),
        user.canViewConfidentialPayroll ? fetchDedup('/api/payroll', bypassCache) : Promise.resolve(null),
        user.canViewConfidentialPayroll ? fetchDedup('/api/reimbursements', bypassCache) : Promise.resolve(null),
      ]);

      if (!intelRes.ok && !invRes.ok && !remRes.ok && !(payrollRes && payrollRes.ok)) {
        setFinanceStatus('error');
        return;
      }

      let monthlyRevenue: number | null = null;
      let monthlyExpenses: number | null = null;
      let kpiOutstanding: number | null = null;
      let kpiApprovedUnpaid: number | null = null;
      if (intelRes.ok) {
        const idata = await intelRes.json();
        if (idata?.kpis) {
          monthlyRevenue = idata.kpis.collectedRevenue ?? null;
          monthlyExpenses = idata.kpis.monthlyCashOutflow ?? null;
          kpiOutstanding = idata.kpis.outstandingReceivables ?? null;
          kpiApprovedUnpaid = idata.kpis.totalExpensesApprovedUnpaid ?? null;
        }
      }

      let overdueCount: number | null = null;
      let dueThisWeekAmount: number | null = null;
      if (invRes.ok) {
        const ivd = await invRes.json();
        const validInvs = (ivd.invoices || []).filter(
          (i: { status?: string }) => i.status !== 'Cancelled'
        );
        overdueCount = validInvs.filter(
          (i: { status?: string; balanceDue?: number; dueDate?: string }) =>
            (i.balanceDue ?? 0) > 0 &&
            (i.status === 'Overdue' || (i.dueDate && i.dueDate < today))
        ).length;
        dueThisWeekAmount = validInvs
          .filter(
            (i: { balanceDue?: number; dueDate?: string }) =>
              (i.balanceDue ?? 0) > 0 &&
              i.dueDate &&
              i.dueDate >= today &&
              i.dueDate <= nextWeek
          )
          .reduce((s: number, i: { balanceDue?: number }) => s + (i.balanceDue ?? 0), 0);
      }

      if (kpiOutstanding !== null || overdueCount !== null) {
        setFinanceSummary({
          outstandingPaymentsFormatted:
            kpiOutstanding !== null ? formatINR(kpiOutstanding) : null,
          receivedThisMonthFormatted:
            monthlyRevenue !== null ? formatINR(monthlyRevenue) : null,
          overdueInvoicesCount: overdueCount,
          dueThisWeekFormatted:
            dueThisWeekAmount !== null ? formatINR(dueThisWeekAmount) : null,
          upcomingExpensesFormatted:
            kpiApprovedUnpaid !== null ? formatINR(kpiApprovedUnpaid) : null,
          isLive: true,
        });
      }

      setLiveCounts((prev) => ({
        ...prev,
        monthlyRevenue,
        monthlyExpenses,
      }));

      if (remRes.ok) {
        const rmd = await remRes.json();
        const mappedReminders: PaymentReminderRecord[] = (rmd.reminders || []).map(
          (r: {
            id: string;
            clientName?: string;
            invoiceNumber?: string;
            balanceDue?: number;
            scheduledDate?: string;
            deliveryStatus?: string;
            channel?: string;
          }) => ({
            id: r.id,
            clientName: r.clientName || r.invoiceNumber || 'Client Invoice',
            amountFormatted: r.balanceDue ? formatINR(r.balanceDue) : '—',
            dueDate: r.scheduledDate || today,
            status: 'pending',
            channel: r.channel || 'In-App',
          })
        );
        setReminders(mappedReminders);
      }

      if (user.canViewConfidentialPayroll && payrollRes && payrollRes.ok) {
        const prd = await payrollRes.json();
        const runs = prd.payrollRuns || [];
        const latestRun = runs[0];
        const items = latestRun?.items || [];
        const awaiting = items.filter(
          (it: { paymentStatus?: string }) => it.paymentStatus !== 'Paid'
        ).length;
        const completed = items.filter(
          (it: { paymentStatus?: string }) => it.paymentStatus === 'Paid'
        ).length;
        const pendingApp = runs.filter(
          (r: { status?: string }) => r.status === 'Calculated' || r.status === 'Pending Approval'
        ).length;

        let unpaidReim = 0;
        if (reimRes && reimRes.ok) {
          const rbd = await reimRes.json();
          unpaidReim = (rbd.reimbursements || [])
            .filter(
              (rb: { approvalStatus?: string; paymentStatus?: string }) =>
                rb.approvalStatus === 'Approved' && rb.paymentStatus === 'Unpaid'
            )
            .reduce((s: number, rb: { amount?: number }) => s + (rb.amount ?? 0), 0);
        }

        setPayrollSummary({
          monthlyTotalFormatted: latestRun
            ? formatINR(latestRun.totalNetPayable ?? 0)
            : formatINR(0),
          employeesAwaitingPayment: latestRun ? awaiting : 0,
          paymentsCompleted: latestRun ? completed : 0,
          pendingApprovals: pendingApp,
          upcomingSalaryDate: latestRun?.periodEnd ?? null,
          outstandingReimbursementsFormatted: formatINR(unpaidReim),
          note: latestRun
            ? `Latest run: ${latestRun.monthLabel} (${latestRun.status})`
            : 'No payroll runs created yet in Supabase.',
        });
      }

      setFinanceStatus('success');
    } catch {
      setFinanceStatus('error');
    }
  }, [isAuthenticatedSession, user.canViewConfidentialPayroll, user.role, fetchDedup]);

  const loadSocialOverview = useCallback(async (bypassCache = false) => {
    if (!isAuthenticatedSession) return;
    setSocialStatus('loading');
    try {
      const [mktAccRes, mktContRes] = await Promise.all([
        fetchDedup('/api/marketing/accounts', bypassCache),
        fetchDedup('/api/marketing/content', bypassCache),
      ]);

      if (!mktAccRes.ok || !mktContRes.ok) {
        setSocialStatus('error');
        return;
      }

      const [accData, contData] = await Promise.all([mktAccRes.json(), mktContRes.json()]);
      const accounts = accData.accounts || [];
      const content = contData.contentItems || contData.content || [];

      const buildChannel = (
        category: SocialMediaChannelMetrics['category'],
        scope: 'Aura Built' | 'Client',
        href: string
      ): SocialMediaChannelMetrics => {
        const scopeAccs = accounts.filter(
          (a: { accountScope?: string; status?: string }) =>
            a.accountScope === scope && a.status !== 'Disconnected'
        );
        const scopeCont = content.filter(
          (c: { accountScope?: string }) => c.accountScope === scope
        );
        return {
          category,
          accountsCount: scopeAccs.length,
          inProduction: scopeCont.filter(
            (c: { status?: string }) => c.status === 'In Production' || c.status === 'Idea'
          ).length,
          awaitingInternalReview: scopeCont.filter(
            (c: { status?: string }) => c.status === 'Internal Review'
          ).length,
          awaitingClientApproval: scopeCont.filter(
            (c: { status?: string }) => c.status === 'Client Approval'
          ).length,
          scheduledPosts: scopeCont.filter(
            (c: { status?: string }) => c.status === 'Scheduled'
          ).length,
          publishedContent: scopeCont.filter(
            (c: { status?: string }) => c.status === 'Published'
          ).length,
          recentEngagementNote:
            scopeAccs.length > 0
              ? `${scopeAccs.length} connected ${scope} channel(s) tracked.`
              : `No ${scope} social accounts added yet.`,
          href,
        };
      };

      setSocialChannels([
        buildChannel('Client Social Media', 'Client', '/marketing/client-accounts'),
        buildChannel('Aura Built Social Media', 'Aura Built', '/marketing/aura-accounts'),
      ]);
      setSocialLoaded(true);
      setSocialStatus('success');
    } catch {
      setSocialStatus('error');
    }
  }, [isAuthenticatedSession, fetchDedup]);

  const loadLiveDashboard = useCallback(async (bypassCache = false) => {
    if (!isAuthenticatedSession) return;
    void loadOperationsAndProjects(bypassCache);
    void loadScheduleAndActivity(bypassCache);
    void loadFinanceAndPayroll(bypassCache);
    void loadSocialOverview(bypassCache);
  }, [
    isAuthenticatedSession,
    loadOperationsAndProjects,
    loadScheduleAndActivity,
    loadFinanceAndPayroll,
    loadSocialOverview,
  ]);

  useEffect(() => {
    if (!isAuthenticatedSession) {
      setKpiStatus('success');
      setProjectsTasksStatus('success');
      setScheduleActivityStatus('success');
      setFinanceStatus('success');
      setSocialStatus('success');
      return;
    }
    void loadLiveDashboard(false);
  }, [isAuthenticatedSession, loadLiveDashboard]);

  const kpiMetrics: KpiMetric[] = useMemo(() => {
    const activeProjects = projects.filter(
      (p) => p.status === 'In Progress'
    ).length;
    const pendingTasks = tasks.filter(
      (t) => t.status !== 'Completed'
    ).length;
    const isLive = isAuthenticatedSession && liveCounts.loaded;

    return [
      {
        id: 'kpi-active-projects',
        title: 'Active Projects',
        value: activeProjects,
        subtitle: `${projects.length} total in workspace`,
        trend: null,
        href: '/projects',
        status: 'info',
        iconName: 'FolderKanban',
        isFixture: !isLive,
      },
      {
        id: 'kpi-active-employees',
        title: 'Active Employees',
        value: liveCounts.activeEmployees,
        subtitle: `${liveCounts.totalEmployees} team members tracked`,
        trend: null,
        href: '/people/employees',
        status: 'success',
        iconName: 'Users',
        isFixture: !isLive,
      },
      {
        id: 'kpi-pending-tasks',
        title: 'Pending Tasks',
        value: pendingTasks,
        subtitle: `${tasks.filter((t) => t.status === 'Overdue').length} overdue/blocked requiring attention`,
        trend: null,
        href: '/operations/tasks',
        status: 'pending',
        iconName: 'CheckSquare',
        isFixture: !isLive,
      },
      {
        id: 'kpi-active-clients',
        title: 'Active Client Accounts',
        value: liveCounts.activeClients,
        subtitle: isLive ? 'Live CRM active clients' : 'CRM accounts in fixture set',
        trend: null,
        href: '/clients/crm',
        status: 'marketing',
        iconName: 'Building2',
        isFixture: !isLive,
      },
      {
        id: 'kpi-site-visits',
        title: "Today's Site Visits",
        value: liveCounts.siteVisitsToday,
        subtitle: 'Field operations schedule',
        trend: null,
        href: '/operations/site-visits',
        status: 'pending',
        iconName: 'MapPin',
        isFixture: !isLive,
      },
      {
        id: 'kpi-deadlines',
        title: 'Upcoming Deadlines',
        value: projects.filter((p) => p.status !== 'Completed').length,
        subtitle: 'Active project deliverables',
        trend: null,
        href: '/projects',
        status: 'overdue',
        iconName: 'CalendarClock',
        isFixture: !isLive,
      },
      {
        id: 'kpi-monthly-revenue',
        title: 'Monthly Revenue',
        value:
          liveCounts.monthlyRevenue !== null
            ? `₹${liveCounts.monthlyRevenue.toLocaleString('en-IN')}`
            : null,
        subtitle:
          liveCounts.monthlyRevenue !== null
            ? 'Collected cash this month'
            : isLive
            ? 'Restricted to Finance/Admin'
            : 'Sign in for live Finance data',
        trend: null,
        href: '/finance/intelligence',
        status: 'finance',
        iconName: 'ArrowUpRight',
        isFixture: false,
      },
      {
        id: 'kpi-monthly-expenses',
        title: 'Monthly Cash Outflow',
        value:
          liveCounts.monthlyExpenses !== null
            ? `₹${liveCounts.monthlyExpenses.toLocaleString('en-IN')}`
            : null,
        subtitle:
          liveCounts.monthlyExpenses !== null
            ? 'Paid expenses, payroll & freelancers'
            : isLive
            ? 'Restricted to Finance/Admin'
            : 'Sign in for live Finance data',
        trend: null,
        href: '/finance/intelligence',
        status: 'finance',
        iconName: 'Receipt',
        isFixture: false,
      },
    ];
  }, [projects, tasks, isAuthenticatedSession, liveCounts]);

  const handleCreateTask = () => {
    void loadLiveDashboard();
  };

  const openProjectSlideOver = (proj: ProjectRecord) => {
    setSlideOverData({
      title: proj.name,
      subtitle: `${proj.code} · ${proj.clientName}`,
      summary: proj.summary,
      badge: (
        <div className="flex items-center gap-2">
          <StatusBadge
            status={
              proj.status === 'Completed'
                ? 'success'
                : proj.status === 'On Hold'
                ? 'pending'
                : 'info'
            }
            label={proj.status}
          />
          {proj.isFixture && <DevFixtureBadge />}
        </div>
      ),
      metadata: [
        { label: 'Project Lead', value: proj.lead },
        { label: 'Deadline', value: proj.deadline },
        { label: 'Completion', value: `${proj.progress}%` },
        {
          label: 'Deliverables',
          value: `${proj.completedDeliverables} / ${proj.deliverablesCount}`,
        },
      ],
      recentActivity: proj.recentActivity,
      fullDetailsHref: '/projects',
    });
  };

  const openEventSlideOver = (ev: ScheduleEvent) => {
    setSlideOverData({
      title: ev.title,
      subtitle: `${ev.category} · ${ev.timeRange}`,
      summary: ev.notes,
      badge: <StatusBadge status={ev.status} label={ev.category} />,
      metadata: [
        { label: 'Time Slot', value: ev.timeRange },
        { label: 'Location / Link', value: ev.locationOrLink },
        { label: 'Participants', value: ev.participants.join(', ') },
      ],
      fullDetailsHref: ev.href,
    });
  };

  const openActivitySlideOver = (item: ActivityItem) => {
    setSlideOverData({
      title: item.title,
      subtitle: `${item.category} · ${item.timestamp}`,
      summary: item.detailSummary,
      badge: <StatusBadge status={item.status} label={item.category} />,
      metadata: [
        { label: 'Actor', value: item.actor },
        { label: 'Timestamp', value: item.timestamp },
      ],
      fullDetailsHref: item.href,
    });
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25 }}
      className="space-y-6 pb-8"
    >
      {/* Sections A & K: Welcome Header + Quick Actions */}
      <WelcomeHeader onQuickAction={(act) => setQuickAction(act)} />

      {/* Section B: 8 Business KPI Cards */}
      <KpiGrid
        metrics={kpiMetrics}
        status={kpiStatus}
        onRetry={() => void loadOperationsAndProjects(true)}
      />

      {/* Phase 04 Live Operations Snapshot (when authenticated) */}
      <OperationsMetricsStrip />

      {/* Sections C & D: Project Overview & Task Overview */}
      <ProjectAndTaskOverview
        projects={projects}
        tasks={tasks}
        status={projectsTasksStatus}
        isLive={isAuthenticatedSession && opsLoaded}
        onSelectProject={openProjectSlideOver}
        onRetry={() => {
          void loadOperationsAndProjects(true);
        }}
      />

      {/* Sections E & J: Today's Schedule & Recent Activity */}
      <ScheduleAndActivity
        schedule={schedule}
        activity={activity}
        status={scheduleActivityStatus}
        isLive={isAuthenticatedSession && scheduleLoaded}
        onSelectEvent={openEventSlideOver}
        onSelectActivity={openActivitySlideOver}
        onRetry={() => {
          void loadScheduleAndActivity(true);
        }}
      />

      {/* Sections F, G & H: Financial Overview, Payment Reminders & Employee Payroll */}
      {isAdminOrSuper(user.role) && (
        <FinanceAndPayrollRow
          reminders={reminders}
          payroll={payrollSummary}
          financeSummary={financeSummary}
          status={financeStatus}
          onRetry={() => {
            void loadFinanceAndPayroll(true);
          }}
        />
      )}

      {/* Section I: Social Media Overview (Client vs Aura Built separated) */}
      <SocialMediaOverviewCard
        channels={socialChannels}
        status={socialStatus}
        isLive={isAuthenticatedSession && socialLoaded}
        onRetry={() => {
          void loadSocialOverview(true);
        }}
      />

      {/* Slide-Over Detail Panel */}
      <DetailSlideOver
        open={Boolean(slideOverData)}
        onClose={() => setSlideOverData(null)}
        data={slideOverData}
      />

      {/* Quick Action Modal */}
      <QuickActionModal
        action={quickAction}
        onClose={() => setQuickAction(null)}
        onTaskCreated={handleCreateTask}
      />
    </motion.div>
  );
}
