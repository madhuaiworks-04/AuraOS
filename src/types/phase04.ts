export type OpsTaskStatus =
  | 'Backlog'
  | 'To Do'
  | 'In Progress'
  | 'Blocked'
  | 'In Review'
  | 'Completed'
  | 'Cancelled';

export type OpsPriority = 'Low' | 'Medium' | 'High' | 'Urgent';

export interface OpsTaskRecord {
  id: string;
  taskCode: string;
  title: string;
  description?: string;
  clientId?: string | null;
  clientName?: string | null;
  projectId?: string | null;
  projectName?: string | null;
  milestoneId?: string | null;
  deliverableId?: string | null;
  assigneeIds: string[];
  assigneeNames: string[];
  createdById?: string | null;
  createdByName?: string | null;
  priority: OpsPriority;
  status: OpsTaskStatus;
  startDate?: string | null;
  dueDate?: string | null;
  estimatedHours: number;
  actualHours: number;
  category: string;
  internalNotes?: string;
  completionDate?: string | null;
  archivedAt?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface TaskCommentRecord {
  id: string;
  taskId: string;
  authorId?: string | null;
  authorName: string;
  body: string;
  isInternal: boolean;
  createdAt: string;
}

export interface TaskDependencyRecord {
  id: string;
  taskId: string;
  dependsOnTaskId: string;
  dependsOnTaskTitle?: string;
  dependsOnStatus?: OpsTaskStatus;
  isMandatory: boolean;
}

export interface TaskActivityLogRecord {
  id: string;
  taskId: string;
  actorId?: string | null;
  actorName: string;
  action: string;
  details?: string;
  createdAt: string;
}

export type CheckpointStatus =
  | 'Pending'
  | 'In Progress'
  | 'Submitted'
  | 'Correction Requested'
  | 'Approved';

export interface TaskCheckpointRecord {
  id: string;
  taskId: string;
  taskTitle?: string;
  projectId?: string | null;
  projectName?: string | null;
  employeeId?: string | null;
  employeeName?: string | null;
  title: string;
  description?: string;
  targetDate: string;
  completionDate?: string | null;
  status: CheckpointStatus;
  progressUpdate?: string;
  blockerInfo?: string;
  managerFeedback?: string;
  reviewedBy?: string | null;
  createdAt: string;
  updatedAt: string;
}

export type TimeSlotStatus = 'Planned' | 'In Progress' | 'Completed' | 'Cancelled';

export interface TimeSlotRecord {
  id: string;
  employeeId: string;
  employeeName: string;
  slotDate: string;
  startTime: string;
  endTime: string;
  taskId?: string | null;
  taskTitle?: string | null;
  projectId?: string | null;
  projectName?: string | null;
  activityDescription: string;
  status: TimeSlotStatus;
  createdAt: string;
  updatedAt: string;
}

export type SiteVisitStatus =
  | 'Scheduled'
  | 'Confirmed'
  | 'In Progress'
  | 'Completed'
  | 'Rescheduled'
  | 'Cancelled';

export interface SiteVisitRecord {
  id: string;
  visitCode: string;
  title: string;
  clientId?: string | null;
  clientName?: string | null;
  projectId?: string | null;
  projectName?: string | null;
  assignedEmployeeId?: string | null;
  assignedEmployeeName?: string | null;
  location: string;
  visitDate: string;
  startTime: string;
  endTime: string;
  purpose: string;
  contactPerson?: string;
  contactNumber?: string;
  status: SiteVisitStatus;
  visitNotes?: string;
  followUpActions?: string;
  createdAt: string;
  updatedAt: string;
}

export interface ExtendedWorkReport {
  id: string;
  employeeId: string;
  employeeName: string;
  reportDate: string;
  tasksWorkedOn: string[];
  summary: string;
  workInProgress?: string;
  blockers?: string;
  timeSpentMinutes: number;
  nextDayPlan?: string;
  attachments: string[];
  reviewStatus: 'Submitted' | 'Reviewed' | 'Correction Requested';
  managerFeedback?: string;
  feedbackBy?: string;
  createdAt: string;
}
