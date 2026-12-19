import fs from 'fs';
import path from 'path';
import {
  ExtendedWorkReport,
  OpsTaskRecord,
  SiteVisitRecord,
  TaskActivityLogRecord,
  TaskCheckpointRecord,
  TaskCommentRecord,
  TaskDependencyRecord,
  TimeSlotRecord,
} from '@/types/phase04';

export interface OpsDatabase {
  tasks: OpsTaskRecord[];
  comments: TaskCommentRecord[];
  dependencies: TaskDependencyRecord[];
  activityLogs: TaskActivityLogRecord[];
  checkpoints: TaskCheckpointRecord[];
  timeSlots: TimeSlotRecord[];
  siteVisits: SiteVisitRecord[];
  workReports: ExtendedWorkReport[];
}

const DATA_DIR = path.join(process.cwd(), 'data');
const DATA_FILE = path.join(DATA_DIR, 'auraos-ops.json');

function buildInitialOpsSeed(): OpsDatabase {
  const now = new Date().toISOString();
  const today = now.slice(0, 10);

  const tasks: OpsTaskRecord[] = [
    {
      id: 'tsk-001',
      taskCode: 'TSK-101',
      title: 'Content & Creative Planning',
      description: 'Define Q1 social campaign concepts and shot list.',
      clientId: 'cl-001',
      clientName: 'Vanguard Retail Group',
      projectId: 'prj-001',
      projectName: 'Brand & Digital Platform Architecture',
      assigneeIds: ['emp-004'],
      assigneeNames: ['Elena Vance'],
      createdById: 'emp-002',
      createdByName: 'Maya Lin',
      priority: 'High',
      status: 'Completed',
      startDate: '2026-12-01',
      dueDate: '2026-12-10',
      estimatedHours: 8,
      actualHours: 7.5,
      category: 'Marketing',
      completionDate: now,
      archivedAt: null,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'tsk-002',
      taskCode: 'TSK-102',
      title: 'Flagship Model Photoshoot & Video Capture',
      description: 'On-site production shoot for hero campaign assets.',
      clientId: 'cl-001',
      clientName: 'Vanguard Retail Group',
      projectId: 'prj-001',
      projectName: 'Brand & Digital Platform Architecture',
      assigneeIds: ['emp-004', 'emp-005'],
      assigneeNames: ['Elena Vance', 'Noah Sterling'],
      createdById: 'emp-002',
      createdByName: 'Maya Lin',
      priority: 'Urgent',
      status: 'In Progress',
      startDate: '2026-12-12',
      dueDate: today,
      estimatedHours: 12,
      actualHours: 6,
      category: 'Production',
      archivedAt: null,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'tsk-003',
      taskCode: 'TSK-103',
      title: 'Reel Editing & Color Grading',
      description: 'Edit flagship shoot footage into 4 vertical reels.',
      clientId: 'cl-001',
      clientName: 'Vanguard Retail Group',
      projectId: 'prj-001',
      projectName: 'Brand & Digital Platform Architecture',
      assigneeIds: ['emp-004'],
      assigneeNames: ['Elena Vance'],
      createdById: 'emp-002',
      createdByName: 'Maya Lin',
      priority: 'High',
      status: 'To Do',
      startDate: today,
      dueDate: '2026-12-20',
      estimatedHours: 10,
      actualHours: 0,
      category: 'Post-Production',
      archivedAt: null,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'tsk-004',
      taskCode: 'TSK-104',
      title: 'AI Lead Triage Pipeline Integration',
      description: 'Connect webhook intake to automated lead scoring.',
      clientId: 'cl-002',
      clientName: 'Nexus AI Systems',
      projectId: 'prj-002',
      projectName: 'AI Workflow Automation Pilot',
      assigneeIds: ['emp-003'],
      assigneeNames: ['Arjun Rao'],
      createdById: 'emp-002',
      createdByName: 'Maya Lin',
      priority: 'High',
      status: 'In Review',
      startDate: '2026-12-05',
      dueDate: '2026-12-14',
      estimatedHours: 16,
      actualHours: 14,
      category: 'Engineering',
      archivedAt: null,
      createdAt: now,
      updatedAt: now,
    },
  ];

  const dependencies: TaskDependencyRecord[] = [
    {
      id: 'dep-001',
      taskId: 'tsk-003',
      dependsOnTaskId: 'tsk-002',
      dependsOnTaskTitle: 'Flagship Model Photoshoot & Video Capture',
      dependsOnStatus: 'In Progress',
      isMandatory: true,
    },
  ];

  const comments: TaskCommentRecord[] = [
    {
      id: 'cmt-001',
      taskId: 'tsk-002',
      authorId: 'emp-002',
      authorName: 'Maya Lin',
      body: 'Lighting rig confirmed for afternoon shoot.',
      isInternal: true,
      createdAt: now,
    },
  ];

  const activityLogs: TaskActivityLogRecord[] = [
    {
      id: 'tlog-001',
      taskId: 'tsk-002',
      actorId: 'emp-002',
      actorName: 'Maya Lin',
      action: 'Task Assigned',
      details: 'Assigned to Elena Vance and Noah Sterling',
      createdAt: now,
    },
  ];

  const checkpoints: TaskCheckpointRecord[] = [
    {
      id: 'chk-001',
      taskId: 'tsk-002',
      taskTitle: 'Flagship Model Photoshoot & Video Capture',
      projectId: 'prj-001',
      projectName: 'Brand & Digital Platform Architecture',
      employeeId: 'emp-004',
      employeeName: 'Elena Vance',
      title: 'Raw Footage Backup & Selects',
      description: 'Confirm all RAW clips are backed up and tagged.',
      targetDate: today,
      status: 'Submitted',
      progressUpdate: '85% of selects uploaded to studio NAS.',
      createdAt: now,
      updatedAt: now,
    },
  ];

  const timeSlots: TimeSlotRecord[] = [
    {
      id: 'tslot-001',
      employeeId: 'emp-004',
      employeeName: 'Elena Vance',
      slotDate: today,
      startTime: '10:00',
      endTime: '12:00',
      taskId: 'tsk-002',
      taskTitle: 'Flagship Model Photoshoot & Video Capture',
      projectId: 'prj-001',
      projectName: 'Brand & Digital Platform Architecture',
      activityDescription: 'Studio prep & shot list alignment',
      status: 'In Progress',
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'tslot-002',
      employeeId: 'emp-003',
      employeeName: 'Arjun Rao',
      slotDate: today,
      startTime: '11:00',
      endTime: '13:00',
      taskId: 'tsk-004',
      taskTitle: 'AI Lead Triage Pipeline Integration',
      projectId: 'prj-002',
      projectName: 'AI Workflow Automation Pilot',
      activityDescription: 'Code review & integration tests',
      status: 'Planned',
      createdAt: now,
      updatedAt: now,
    },
  ];

  const siteVisits: SiteVisitRecord[] = [
    {
      id: 'sv-001',
      visitCode: 'SV-101',
      title: 'Downtown Flagship Production Walk',
      clientId: 'cl-001',
      clientName: 'Vanguard Retail Group',
      projectId: 'prj-001',
      projectName: 'Brand & Digital Platform Architecture',
      assignedEmployeeId: 'emp-005',
      assignedEmployeeName: 'Noah Sterling',
      location: 'Vanguard Flagship Store, 5th Ave',
      visitDate: today,
      startTime: '15:30',
      endTime: '17:00',
      purpose: 'Lighting & camera placement inspection',
      contactPerson: 'Sophia Laurent',
      contactNumber: '+1 (555) 201-4401',
      status: 'Confirmed',
      visitNotes: 'Bring wide-angle lens and light meter.',
      createdAt: now,
      updatedAt: now,
    },
  ];

  const workReports: ExtendedWorkReport[] = [
    {
      id: 'wrep-001',
      employeeId: 'emp-003',
      employeeName: 'Arjun Rao',
      reportDate: today,
      tasksWorkedOn: ['TSK-104'],
      summary: 'Completed AI Lead Triage Pipeline integration and submitted for review.',
      workInProgress: 'Monitoring webhook latency metrics.',
      blockers: 'None',
      timeSpentMinutes: 420,
      nextDayPlan: 'Address review feedback and deploy staging.',
      attachments: [],
      reviewStatus: 'Reviewed',
      managerFeedback: 'Solid throughput and clean error handling.',
      feedbackBy: 'Maya Lin',
      createdAt: now,
    },
  ];

  return {
    tasks,
    comments,
    dependencies,
    activityLogs,
    checkpoints,
    timeSlots,
    siteVisits,
    workReports,
  };
}

export function readOpsDb(): OpsDatabase {
  if (process.env.NODE_ENV === 'production') {
    throw new Error('Local JSON operations store is unconditionally disabled in production.');
  }
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(DATA_FILE)) {
    const seed = buildInitialOpsSeed();
    fs.writeFileSync(DATA_FILE, JSON.stringify(seed, null, 2), 'utf8');
    return seed;
  }
  return JSON.parse(fs.readFileSync(DATA_FILE, 'utf8')) as OpsDatabase;
}

export function writeOpsDb(db: OpsDatabase): void {
  if (process.env.NODE_ENV === 'production') {
    throw new Error('Local JSON operations store is unconditionally disabled in production.');
  }
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  fs.writeFileSync(DATA_FILE, JSON.stringify(db, null, 2), 'utf8');
}
