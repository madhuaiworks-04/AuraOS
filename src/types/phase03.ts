export type ClientStatus = 'Active' | 'Potential' | 'Onboarding' | 'Inactive' | 'Archived';

export interface ClientRecord {
  id: string;
  clientCode: string;
  companyName: string;
  contactPerson: string;
  email: string;
  phone: string;
  whatsapp?: string;
  businessCategory: string;
  website?: string;
  address?: string;
  city?: string;
  state?: string;
  gstin?: string;
  clientSource?: string;
  assignedAccountManagerId?: string | null;
  assignedAccountManagerName?: string | null;
  status: ClientStatus;
  notes?: string;
  archivedAt?: string | null;
  createdAt: string;
  updatedAt: string;
}

export type LeadStatus =
  | 'New'
  | 'Contacted'
  | 'Qualified'
  | 'Proposal Sent'
  | 'Negotiation'
  | 'Won'
  | 'Lost';

export type PriorityLevel = 'Low' | 'Medium' | 'High' | 'Urgent';

export interface LeadRecord {
  id: string;
  leadCode: string;
  contactName: string;
  businessName: string;
  email: string;
  phone: string;
  serviceInterested: string;
  leadSource?: string;
  estimatedDealValue: number;
  assignedEmployeeId?: string | null;
  assignedEmployeeName?: string | null;
  expectedClosingDate?: string;
  priority: PriorityLevel;
  status: LeadStatus;
  notes?: string;
  nextFollowUpDate?: string;
  convertedClientId?: string | null;
  convertedAt?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface LeadActivityRecord {
  id: string;
  leadId: string;
  actorId?: string | null;
  actorName: string;
  activityType: string;
  summary: string;
  createdAt: string;
}

export type CrmProjectStatus =
  | 'Planning'
  | 'Not Started'
  | 'In Progress'
  | 'On Hold'
  | 'Review'
  | 'Completed'
  | 'Cancelled'
  | 'Archived';

export interface CrmProjectRecord {
  id: string;
  projectCode: string;
  name: string;
  clientId: string;
  clientName: string;
  description?: string;
  category: string;
  projectManagerId?: string | null;
  projectManagerName?: string | null;
  startDate: string;
  deadline: string;
  estimatedBudget: number;
  agreedValue: number;
  priority: PriorityLevel;
  status: CrmProjectStatus;
  computedProgress: number;
  notes?: string;
  archivedAt?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ProjectMemberRecord {
  id: string;
  projectId: string;
  employeeId: string;
  employeeName: string;
  designation: string;
  responsibility: string;
  assignedAt: string;
}

export type MilestoneStatus = 'Not Started' | 'In Progress' | 'Completed' | 'On Hold' | 'Overdue';

export interface ProjectMilestoneRecord {
  id: string;
  projectId: string;
  name: string;
  description?: string;
  startDate?: string;
  dueDate: string;
  ownerId?: string | null;
  ownerName?: string | null;
  status: MilestoneStatus;
  completionDate?: string | null;
  createdAt: string;
  updatedAt: string;
}

export type DeliverableReviewStatus =
  | 'Not Started'
  | 'In Progress'
  | 'Internal Review'
  | 'Client Review'
  | 'Approved'
  | 'Revision Required'
  | 'Delivered';

export type ApprovalStatus =
  | 'Draft'
  | 'Submitted'
  | 'Pending'
  | 'Approved'
  | 'Revision Requested'
  | 'Rejected';

export interface ProjectDeliverableRecord {
  id: string;
  projectId: string;
  projectName?: string;
  clientId: string;
  clientName?: string;
  name: string;
  description?: string;
  assignedEmployeeId?: string | null;
  assignedEmployeeName?: string | null;
  dueDate: string;
  currentVersion: number;
  attachmentRef?: string;
  reviewStatus: DeliverableReviewStatus;
  approvalStatus: ApprovalStatus;
  createdAt: string;
  updatedAt: string;
}

export interface DeliverableVersionRecord {
  id: string;
  deliverableId: string;
  versionNumber: number;
  attachmentRef?: string;
  notes?: string;
  submittedBy?: string | null;
  isApprovedSnapshot: boolean;
  createdAt: string;
}

export type MeetingType =
  | 'Client Meeting'
  | 'Internal Meeting'
  | 'Project Review'
  | 'Sales Meeting'
  | 'Strategy Meeting';

export interface MeetingRecord {
  id: string;
  title: string;
  clientId?: string | null;
  clientName?: string | null;
  projectId?: string | null;
  projectName?: string | null;
  meetingDate: string;
  startTime: string;
  endTime: string;
  meetingType: MeetingType;
  locationOrLink?: string;
  organizerId?: string | null;
  organizerName?: string | null;
  participantIds: string[];
  agenda?: string;
  notes?: string;
  decisions?: string;
  status: 'Scheduled' | 'Completed' | 'Cancelled';
  createdAt: string;
  updatedAt: string;
}

export type ApprovalType =
  | 'Design Approval'
  | 'Content Approval'
  | 'Deliverable Approval'
  | 'Project Milestone Approval'
  | 'Proposal Approval';

export interface ClientApprovalRecord {
  id: string;
  clientId: string;
  clientName?: string;
  projectId: string;
  projectName?: string;
  deliverableId?: string | null;
  milestoneId?: string | null;
  approvalType: ApprovalType;
  title: string;
  submittedVersion: number;
  submittedBy?: string | null;
  submittedByName?: string | null;
  submittedAt: string;
  reviewedBy?: string | null;
  reviewedAt?: string | null;
  status: ApprovalStatus;
  clientComments?: string;
  createdAt: string;
  updatedAt: string;
}

export interface ClientApprovalHistoryRecord {
  id: string;
  approvalId: string;
  actorName: string;
  action: string;
  comments?: string;
  createdAt: string;
}
