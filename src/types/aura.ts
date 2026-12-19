import { SemanticStatus } from '@/lib/theme/tokens';

export type WidgetStatus = 'loading' | 'empty' | 'success' | 'error';

export type UserRole =
  | 'super_admin'
  | 'admin'
  | 'manager'
  | 'team_lead'
  | 'employee'
  | 'freelancer'
  | 'member';

export interface UserProfile {
  id: string;
  employeeId?: string;
  employeeCode?: string;
  name: string;
  email: string;
  role: UserRole;
  roleTitle: string;
  workspaceName: string;
  avatarInitials: string;
  canViewConfidentialPayroll: boolean;
  permissions?: string[];
}

export interface KpiMetric {
  id: string;
  title: string;
  value: string | number | null;
  unit?: string;
  subtitle?: string;
  trend?: {
    direction: 'up' | 'down' | 'neutral';
    percentage: string;
    label: string;
  } | null;
  href: string;
  status: SemanticStatus;
  iconName: string;
  isConfidential?: boolean;
  isFixture?: boolean;
}

export type ProjectStatus = 'Completed' | 'In Progress' | 'On Hold' | 'Planning';

export interface ProjectRecord {
  id: string;
  code: string;
  name: string;
  clientName: string;
  status: ProjectStatus;
  progress: number;
  deadline: string;
  lead: string;
  deliverablesCount: number;
  completedDeliverables: number;
  summary: string;
  recentActivity: string[];
  isFixture: boolean;
}

export type TaskStatus =
  | 'Not Started'
  | 'In Progress'
  | 'On Hold'
  | 'Completed'
  | 'Overdue';

export interface TaskRecord {
  id: string;
  title: string;
  projectCode: string;
  projectName: string;
  assignee: string;
  status: TaskStatus;
  priority: 'Low' | 'Medium' | 'High' | 'Urgent';
  dueDate: string;
  description: string;
  recentActivity: string[];
  isFixture: boolean;
}

export interface ScheduleEvent {
  id: string;
  title: string;
  category: 'Employee Schedule' | 'Team Meeting' | 'Client Meeting' | 'Site Visit' | 'Deadline';
  timeRange: string;
  locationOrLink: string;
  participants: string[];
  href: string;
  status: SemanticStatus;
  notes: string;
  isFixture: boolean;
}

export interface PaymentReminderRecord {
  id: string;
  invoiceNumber: string;
  clientName: string;
  amountFormatted: string | null;
  dueDate: string;
  nextFollowUp: string;
  reminderStatus: 'Scheduled' | 'Sent' | 'Overdue' | 'Awaiting Setup';
  semanticStatus: SemanticStatus;
  notes: string;
  isFixture: boolean;
}

export interface EmployeeRecord {
  id: string;
  name: string;
  role: string;
  department: string;
  status: 'Active' | 'On Leave' | 'Remote';
  email: string;
  activeTasks: number;
  isFixture: boolean;
}

export interface PayrollSummary {
  monthlyTotalFormatted: string | null;
  employeesAwaitingPayment: number | null;
  paymentsCompleted: number | null;
  pendingApprovals: number | null;
  upcomingSalaryDate: string | null;
  outstandingReimbursementsFormatted: string | null;
  note: string;
}

export interface SocialMediaChannelMetrics {
  category: 'Client Social Media' | 'Aura Built Social Media';
  accountsCount: number | null;
  inProduction: number | null;
  awaitingInternalReview: number | null;
  awaitingClientApproval: number | null;
  scheduledPosts: number | null;
  publishedContent: number | null;
  recentEngagementNote: string;
  href: string;
}

export interface ActivityItem {
  id: string;
  category:
    | 'Task'
    | 'Submission'
    | 'Project'
    | 'Approval'
    | 'Site Visit'
    | 'Payment'
    | 'Reminder'
    | 'Publishing';
  title: string;
  actor: string;
  timestamp: string;
  status: SemanticStatus;
  href: string;
  detailSummary: string;
  isFixture: boolean;
}

export interface NotificationItem {
  id: string;
  title: string;
  description: string;
  timestamp: string;
  read: boolean;
  status: SemanticStatus;
  href: string;
}

/* ==========================================================================
   Phase 02: Employee Management, RBAC, Attendance, Leave & Work Reports
   ========================================================================== */

export type EmploymentType =
  | 'Full-Time'
  | 'Part-Time'
  | 'Internship'
  | 'Contract'
  | 'Temporary'
  | 'Freelancer';
export type EmploymentStatus = 'Active' | 'On Leave' | 'Probation' | 'Archived';
export type EmployeeAvailability = 'Available' | 'In Meeting' | 'On Site' | 'Remote' | 'Offline' | 'On Leave';
export type AccountStatus = 'Active' | 'Invited' | 'Deactivated';

export interface EmployeeProfile {
  id: string;
  authUserId?: string | null;
  employeeCode: string;
  fullName: string;
  avatarUrl?: string;
  email: string;
  phone: string;
  address?: string;
  emergencyContactName?: string;
  emergencyContactPhone?: string;
  designation: string;
  department: string;
  employmentType: EmploymentType;
  joiningDate: string;
  managerId?: string | null;
  managerName?: string | null;
  role: UserRole;
  skills: string[];
  responsibilities: string[];
  employmentStatus: EmploymentStatus;
  availability: EmployeeAvailability;
  accountStatus: AccountStatus;
  leaveBalanceDays: number;
  archivedAt?: string | null;
  archivedBy?: string | null;
  archivedByName?: string | null;
  previousEmploymentStatus?: EmploymentStatus | null;
  previousAccountStatus?: AccountStatus | null;
  previousRole?: UserRole | null;
  createdAt: string;
  updatedAt: string;
}

export type AttendanceStatus =
  | 'Present'
  | 'Absent'
  | 'Late'
  | 'Half Day'
  | 'On Leave'
  | 'Holiday'
  | 'Work From Home'
  | 'Pending Verification';

export interface AttendanceRecord {
  id: string;
  employeeId: string;
  employeeCode: string;
  employeeName: string;
  department: string;
  date: string; // YYYY-MM-DD
  checkInAt: string | null;
  checkOutAt: string | null;
  totalMinutes: number;
  status: AttendanceStatus;
  location?: string;
  notes?: string;
  updatedAt: string;
}

export type CorrectionStatus = 'Pending' | 'Approved' | 'Rejected';

export interface AttendanceCorrectionRequest {
  id: string;
  attendanceId?: string;
  employeeId: string;
  employeeName: string;
  department: string;
  date: string;
  requestedCheckIn: string | null;
  requestedCheckOut: string | null;
  requestedStatus: AttendanceStatus;
  reason: string;
  status: CorrectionStatus;
  reviewedBy?: string;
  reviewComment?: string;
  reviewedAt?: string;
  createdAt: string;
}

export interface AttendanceAuditEntry {
  id: string;
  attendanceId?: string;
  employeeId: string;
  employeeName: string;
  actorId: string;
  actorName: string;
  action: string;
  previousState?: string;
  newState?: string;
  comment?: string;
  createdAt: string;
}

export type LeaveStatus = 'Pending' | 'Approved' | 'Rejected';

export interface LeaveRequestRecord {
  id: string;
  employeeId: string;
  employeeName: string;
  department: string;
  leaveType: 'Annual' | 'Sick' | 'Personal' | 'Unpaid';
  startDate: string;
  endDate: string;
  days: number;
  reason: string;
  status: LeaveStatus;
  reviewedBy?: string;
  reviewComment?: string;
  createdAt: string;
}

export interface DailyWorkReport {
  id: string;
  employeeId: string;
  employeeName: string;
  reportDate: string;
  summary: string;
  completedItems: string[];
  blockers?: string;
  managerFeedback?: string;
  feedbackBy?: string;
  createdAt: string;
}

export interface DepartmentRecord {
  id: string;
  name: string;
  description?: string;
  headEmployeeId?: string | null;
}

export interface LeaveBalanceRecord {
  id: string;
  employeeId: string;
  leaveType: 'Annual' | 'Sick' | 'Personal' | 'Unpaid';
  year: number;
  allocatedDays: number;
  usedDays: number;
}

export interface WorkScheduleRecord {
  id: string;
  employeeId: string;
  dayOfWeek: number;
  startTime: string;
  endTime: string;
  isRemote: boolean;
  isWorkingDay: boolean;
}

export interface TimesheetRecord {
  id: string;
  employeeId: string;
  employeeName: string;
  weekStartDate: string;
  totalMinutes: number;
  status: 'Draft' | 'Submitted' | 'Approved' | 'Rejected';
  approvedBy?: string | null;
  submittedAt?: string | null;
}

export interface AdminAuditLogEntry {
  id: string;
  actorId: string | null;
  actorName: string;
  actorRole: string;
  targetEmployeeId: string | null;
  targetEmail: string;
  action: string;
  previousRole: string | null;
  newRole: string | null;
  result: 'SUCCESS' | 'DENIED' | 'FAILED';
  reason?: string | null;
  createdAt: string;
}
