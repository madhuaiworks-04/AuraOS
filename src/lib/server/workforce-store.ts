import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import {
  AdminAuditLogEntry,
  AttendanceAuditEntry,
  AttendanceCorrectionRequest,
  AttendanceRecord,
  DailyWorkReport,
  DepartmentRecord,
  EmployeeProfile,
  LeaveBalanceRecord,
  LeaveRequestRecord,
  TimesheetRecord,
  WorkScheduleRecord,
} from '@/types/aura';
import { hashPassword, hashToken } from './auth-crypto';

interface StoredAccount {
  employeeId: string;
  email: string;
  passwordHash: string;
}

interface StoredInvitation {
  id: string;
  employeeId: string;
  email: string;
  tokenHash: string;
  expiresAt: string;
  acceptedAt: string | null;
}

export interface StoredResetToken {
  jti: string;
  employeeId: string;
  expiresAt: string;
  usedAt: string | null;
}

export interface WorkforceDatabase {
  employees: EmployeeProfile[];
  departments: DepartmentRecord[];
  accounts: StoredAccount[];
  invitations: StoredInvitation[];
  passwordResetTokens: StoredResetToken[];
  attendance: AttendanceRecord[];
  corrections: AttendanceCorrectionRequest[];
  auditLogs: AttendanceAuditEntry[];
  leaveRequests: LeaveRequestRecord[];
  leaveBalances: LeaveBalanceRecord[];
  workReports: DailyWorkReport[];
  workSchedules: WorkScheduleRecord[];
  timesheets: TimesheetRecord[];
  adminAuditLogs?: AdminAuditLogEntry[];
}

const DATA_DIR = path.join(process.cwd(), 'data');
const DATA_FILE = path.join(DATA_DIR, 'auraos-workforce.json');

function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

function buildInitialSeed(): WorkforceDatabase {
  const today = todayIso();
  const now = new Date().toISOString();
  // Default dev credential for initial seeded accounts (hashed with scrypt)
  const defaultPassHash = hashPassword('AuraBuilt2026!');

  const employees: EmployeeProfile[] = [
    {
      id: 'emp-001',
      employeeCode: 'AURA-001',
      fullName: 'Workspace Administrator',
      email: 'admin@aurabuilt.local',
      phone: '+1 (555) 010-1001',
      address: 'Aura Built HQ, Suite 400',
      emergencyContactName: 'HQ Operations Desk',
      emergencyContactPhone: '+1 (555) 010-9999',
      designation: 'Executive Administrator',
      department: 'Executive',
      employmentType: 'Full-Time',
      joiningDate: '2024-01-15',
      managerId: null,
      managerName: null,
      role: 'super_admin',
      skills: ['Business Strategy', 'Operations', 'Financial Governance'],
      responsibilities: ['Organization-wide governance', 'Executive approvals'],
      employmentStatus: 'Active',
      availability: 'Available',
      accountStatus: 'Active',
      leaveBalanceDays: 20,
      archivedAt: null,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'emp-002',
      employeeCode: 'AURA-002',
      fullName: 'Maya Lin',
      email: 'maya.lin@aurabuilt.local',
      phone: '+1 (555) 010-1002',
      address: '420 Mercer St, Apt 8B',
      emergencyContactName: 'Daniel Lin',
      emergencyContactPhone: '+1 (555) 010-8821',
      designation: 'Head of Operations',
      department: 'Operations',
      employmentType: 'Full-Time',
      joiningDate: '2024-03-01',
      managerId: 'emp-001',
      managerName: 'Workspace Administrator',
      role: 'manager',
      skills: ['Program Management', 'Client Delivery', 'Resource Planning'],
      responsibilities: ['Operations team oversight', 'Attendance & leave approvals'],
      employmentStatus: 'Active',
      availability: 'In Meeting',
      accountStatus: 'Active',
      leaveBalanceDays: 16,
      archivedAt: null,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'emp-003',
      employeeCode: 'AURA-003',
      fullName: 'Arjun Rao',
      email: 'arjun.rao@aurabuilt.local',
      phone: '+1 (555) 010-1003',
      address: '88 Howard St, Floor 3',
      emergencyContactName: 'Priya Rao',
      emergencyContactPhone: '+1 (555) 010-7740',
      designation: 'Senior AI Systems Architect',
      department: 'Engineering',
      employmentType: 'Full-Time',
      joiningDate: '2024-06-10',
      managerId: 'emp-002',
      managerName: 'Maya Lin',
      role: 'team_lead',
      skills: ['TypeScript', 'Next.js', 'AI Pipelines', 'PostgreSQL'],
      responsibilities: ['Platform architecture', 'AI workflow delivery'],
      employmentStatus: 'Active',
      availability: 'Available',
      accountStatus: 'Active',
      leaveBalanceDays: 18,
      archivedAt: null,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'emp-004',
      employeeCode: 'AURA-004',
      fullName: 'Elena Vance',
      email: 'elena.vance@aurabuilt.local',
      phone: '+1 (555) 010-1004',
      address: '19 Crosby St',
      emergencyContactName: 'Marcus Vance',
      emergencyContactPhone: '+1 (555) 010-6632',
      designation: 'Brand & Social Producer',
      department: 'Marketing',
      employmentType: 'Full-Time',
      joiningDate: '2025-01-20',
      managerId: 'emp-002',
      managerName: 'Maya Lin',
      role: 'employee',
      skills: ['Content Strategy', 'Art Direction', 'Campaign Analytics'],
      responsibilities: ['Client social calendars', 'Aura Built brand channels'],
      employmentStatus: 'Active',
      availability: 'Remote',
      accountStatus: 'Active',
      leaveBalanceDays: 15,
      archivedAt: null,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'emp-005',
      employeeCode: 'AURA-005',
      fullName: 'Noah Sterling',
      email: 'noah.sterling@aurabuilt.local',
      phone: '+1 (555) 010-1005',
      address: '305 Broadway',
      emergencyContactName: 'Claire Sterling',
      emergencyContactPhone: '+1 (555) 010-5519',
      designation: 'Field & Shoot Coordinator',
      department: 'Operations',
      employmentType: 'Contract',
      joiningDate: '2025-05-12',
      managerId: 'emp-002',
      managerName: 'Maya Lin',
      role: 'freelancer',
      skills: ['On-Site Production', 'Lighting', 'Client Logistics'],
      responsibilities: ['Site visits', 'Production shoots'],
      employmentStatus: 'On Leave',
      availability: 'On Leave',
      accountStatus: 'Active',
      leaveBalanceDays: 10,
      archivedAt: null,
      createdAt: now,
      updatedAt: now,
    },
  ];

  const accounts: StoredAccount[] = employees.map((e) => ({
    employeeId: e.id,
    email: e.email,
    passwordHash: defaultPassHash,
  }));

  const attendance: AttendanceRecord[] = [
    {
      id: 'att-001',
      employeeId: 'emp-001',
      employeeCode: 'AURA-001',
      employeeName: 'Workspace Administrator',
      department: 'Executive',
      date: today,
      checkInAt: `${today}T09:02:00.000Z`,
      checkOutAt: null,
      totalMinutes: 0,
      status: 'Present',
      location: 'Aura Built HQ',
      notes: 'Executive session started',
      updatedAt: now,
    },
    {
      id: 'att-002',
      employeeId: 'emp-002',
      employeeCode: 'AURA-002',
      employeeName: 'Maya Lin',
      department: 'Operations',
      date: today,
      checkInAt: `${today}T09:15:00.000Z`,
      checkOutAt: null,
      totalMinutes: 0,
      status: 'Present',
      location: 'Aura Built HQ',
      updatedAt: now,
    },
    {
      id: 'att-003',
      employeeId: 'emp-003',
      employeeCode: 'AURA-003',
      employeeName: 'Arjun Rao',
      department: 'Engineering',
      date: today,
      checkInAt: `${today}T09:42:00.000Z`,
      checkOutAt: null,
      totalMinutes: 0,
      status: 'Late',
      location: 'Aura Built HQ',
      notes: 'Arrived after transit delay',
      updatedAt: now,
    },
    {
      id: 'att-004',
      employeeId: 'emp-004',
      employeeCode: 'AURA-004',
      employeeName: 'Elena Vance',
      department: 'Marketing',
      date: today,
      checkInAt: `${today}T09:05:00.000Z`,
      checkOutAt: null,
      totalMinutes: 0,
      status: 'Work From Home',
      location: 'Remote',
      updatedAt: now,
    },
    {
      id: 'att-005',
      employeeId: 'emp-005',
      employeeCode: 'AURA-005',
      employeeName: 'Noah Sterling',
      department: 'Operations',
      date: today,
      checkInAt: null,
      checkOutAt: null,
      totalMinutes: 0,
      status: 'On Leave',
      notes: 'Approved personal leave',
      updatedAt: now,
    },
  ];

  const corrections: AttendanceCorrectionRequest[] = [
    {
      id: 'corr-001',
      attendanceId: 'att-003',
      employeeId: 'emp-003',
      employeeName: 'Arjun Rao',
      department: 'Engineering',
      date: today,
      requestedCheckIn: `${today}T09:00:00.000Z`,
      requestedCheckOut: null,
      requestedStatus: 'Present',
      reason: 'Joined client call from transit at 09:00 before badging in at HQ.',
      status: 'Pending',
      createdAt: now,
    },
  ];

  const auditLogs: AttendanceAuditEntry[] = [
    {
      id: 'aud-001',
      attendanceId: 'att-003',
      employeeId: 'emp-003',
      employeeName: 'Arjun Rao',
      actorId: 'emp-003',
      actorName: 'Arjun Rao',
      action: 'Correction Requested',
      previousState: 'Late (09:42)',
      newState: 'Requested Present (09:00)',
      comment: 'Joined client call from transit at 09:00 before badging in at HQ.',
      createdAt: now,
    },
  ];

  const leaveRequests: LeaveRequestRecord[] = [
    {
      id: 'lv-001',
      employeeId: 'emp-005',
      employeeName: 'Noah Sterling',
      department: 'Operations',
      leaveType: 'Personal',
      startDate: today,
      endDate: today,
      days: 1,
      reason: 'Scheduled personal appointment',
      status: 'Approved',
      reviewedBy: 'Maya Lin',
      reviewComment: 'Approved — coverage assigned.',
      createdAt: now,
    },
    {
      id: 'lv-002',
      employeeId: 'emp-004',
      employeeName: 'Elena Vance',
      department: 'Marketing',
      leaveType: 'Annual',
      startDate: '2026-12-24',
      endDate: '2026-12-26',
      days: 3,
      reason: 'Year-end holiday travel',
      status: 'Pending',
      createdAt: now,
    },
  ];

  const workReports: DailyWorkReport[] = [
    {
      id: 'rep-001',
      employeeId: 'emp-003',
      employeeName: 'Arjun Rao',
      reportDate: today,
      summary: 'Completed Phase 02 RBAC schema and attendance API endpoints.',
      completedItems: ['Supabase SQL migration', 'Attendance audit trail endpoints'],
      blockers: 'None',
      managerFeedback: 'Clean architecture — ready for QA.',
      feedbackBy: 'Maya Lin',
      createdAt: now,
    },
  ];

  const departments: DepartmentRecord[] = [
    { id: 'dept-exec', name: 'Executive', description: 'Executive leadership and governance', headEmployeeId: 'emp-001' },
    { id: 'dept-ops', name: 'Operations', description: 'Agency operations and field production', headEmployeeId: 'emp-002' },
    { id: 'dept-eng', name: 'Engineering', description: 'Software and AI systems engineering', headEmployeeId: 'emp-003' },
    { id: 'dept-mkt', name: 'Marketing', description: 'Social media, content, and brand strategy', headEmployeeId: 'emp-004' },
    { id: 'dept-des', name: 'Design', description: 'UI/UX and brand design', headEmployeeId: null },
    { id: 'dept-fin', name: 'Finance', description: 'Accounting, billing, and payroll', headEmployeeId: null },
  ];

  const currentYear = new Date().getFullYear();
  const leaveBalances: LeaveBalanceRecord[] = employees.map((e) => ({
    id: `lb-${e.id}`,
    employeeId: e.id,
    leaveType: 'Annual',
    year: currentYear,
    allocatedDays: e.leaveBalanceDays,
    usedDays: 0,
  }));

  const workSchedules: WorkScheduleRecord[] = [
    { id: 'ws-001', employeeId: 'emp-001', dayOfWeek: 1, startTime: '09:00', endTime: '18:00', isRemote: false, isWorkingDay: true },
    { id: 'ws-002', employeeId: 'emp-002', dayOfWeek: 1, startTime: '09:00', endTime: '18:00', isRemote: false, isWorkingDay: true },
    { id: 'ws-003', employeeId: 'emp-004', dayOfWeek: 1, startTime: '09:00', endTime: '18:00', isRemote: true, isWorkingDay: true },
  ];

  const timesheets: TimesheetRecord[] = [
    { id: 'ts-001', employeeId: 'emp-003', employeeName: 'Arjun Rao', weekStartDate: today, totalMinutes: 2400, status: 'Submitted', submittedAt: now },
  ];

  return {
    employees,
    departments,
    accounts,
    invitations: [],
    passwordResetTokens: [],
    attendance,
    corrections,
    auditLogs,
    leaveRequests,
    leaveBalances,
    workReports,
    workSchedules,
    timesheets,
    adminAuditLogs: [],
  };
}

export function readWorkforceDb(): WorkforceDatabase {
  if (process.env.NODE_ENV === 'production') {
    throw new Error('Local JSON workforce store is unconditionally disabled in production.');
  }
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(DATA_FILE)) {
    const seed = buildInitialSeed();
    fs.writeFileSync(DATA_FILE, JSON.stringify(seed, null, 2), 'utf8');
    return seed;
  }
  const raw = fs.readFileSync(DATA_FILE, 'utf8');
  const parsed = JSON.parse(raw) as WorkforceDatabase;
  if (!parsed.passwordResetTokens) parsed.passwordResetTokens = [];
  if (!parsed.departments) parsed.departments = [];
  if (!parsed.leaveBalances) parsed.leaveBalances = [];
  if (!parsed.workSchedules) parsed.workSchedules = [];
  if (!parsed.adminAuditLogs) parsed.adminAuditLogs = [];
  if (!parsed.timesheets) parsed.timesheets = [];
  return parsed;
}

export function writeWorkforceDb(db: WorkforceDatabase): void {
  if (process.env.NODE_ENV === 'production') {
    throw new Error('Local JSON workforce store is unconditionally disabled in production.');
  }
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  fs.writeFileSync(DATA_FILE, JSON.stringify(db, null, 2), 'utf8');
}

export function createInvitationToken(employeeId: string, email: string): {
  rawToken: string;
  invitationId: string;
} {
  const db = readWorkforceDb();
  const rawToken = crypto.randomBytes(24).toString('hex');
  const invitationId = `inv-${crypto.randomUUID()}`;
  const expiresAt = new Date(Date.now() + 1000 * 60 * 60 * 48).toISOString();

  db.invitations.push({
    id: invitationId,
    employeeId,
    email: email.toLowerCase(),
    tokenHash: hashToken(rawToken),
    expiresAt,
    acceptedAt: null,
  });
  writeWorkforceDb(db);
  return { rawToken, invitationId };
}
