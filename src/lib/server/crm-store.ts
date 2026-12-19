import fs from 'fs';
import path from 'path';
import {
  ClientApprovalHistoryRecord,
  ClientApprovalRecord,
  ClientRecord,
  CrmProjectRecord,
  DeliverableVersionRecord,
  LeadActivityRecord,
  LeadRecord,
  MeetingRecord,
  ProjectDeliverableRecord,
  ProjectMemberRecord,
  ProjectMilestoneRecord,
} from '@/types/phase03';

export interface CrmDatabase {
  clients: ClientRecord[];
  leads: LeadRecord[];
  leadActivities: LeadActivityRecord[];
  projects: CrmProjectRecord[];
  projectMembers: ProjectMemberRecord[];
  milestones: ProjectMilestoneRecord[];
  deliverables: ProjectDeliverableRecord[];
  deliverableVersions: DeliverableVersionRecord[];
  meetings: MeetingRecord[];
  approvals: ClientApprovalRecord[];
  approvalHistory: ClientApprovalHistoryRecord[];
}

const DATA_DIR = path.join(process.cwd(), 'data');
const DATA_FILE = path.join(DATA_DIR, 'auraos-crm.json');

function buildInitialCrmSeed(): CrmDatabase {
  const now = new Date().toISOString();
  const today = now.slice(0, 10);

  const clients: ClientRecord[] = [
    {
      id: 'cl-001',
      clientCode: 'CL-001',
      companyName: 'Vanguard Retail Group',
      contactPerson: 'Sophia Laurent',
      email: 'sophia@vanguardretail.example',
      phone: '+1 (555) 201-4401',
      whatsapp: '+1 (555) 201-4401',
      businessCategory: 'Luxury Retail',
      website: 'https://vanguardretail.example',
      city: 'New York',
      state: 'NY',
      clientSource: 'Executive Referral',
      assignedAccountManagerId: 'emp-002',
      assignedAccountManagerName: 'Maya Lin',
      status: 'Active',
      notes: 'Flagship omnichannel architecture & Q1 campaign.',
      archivedAt: null,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'cl-002',
      clientCode: 'CL-002',
      companyName: 'Nexus AI Systems',
      contactPerson: 'Marcus Chen',
      email: 'marcus@nexusai.example',
      phone: '+1 (555) 201-4402',
      businessCategory: 'SaaS & AI',
      city: 'San Francisco',
      state: 'CA',
      clientSource: 'Inbound Website',
      assignedAccountManagerId: 'emp-003',
      assignedAccountManagerName: 'Arjun Rao',
      status: 'Active',
      notes: 'AI automation pilot and web platform.',
      archivedAt: null,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'cl-003',
      clientCode: 'CL-003',
      companyName: 'Solstice Hospitality',
      contactPerson: 'Amara Patel',
      email: 'amara@solsticehotels.example',
      phone: '+1 (555) 201-4403',
      businessCategory: 'Hospitality',
      city: 'Miami',
      state: 'FL',
      clientSource: 'Partner Network',
      assignedAccountManagerId: 'emp-002',
      assignedAccountManagerName: 'Maya Lin',
      status: 'Potential',
      notes: 'Social retainer renewal & brand refresh.',
      archivedAt: null,
      createdAt: now,
      updatedAt: now,
    },
  ];

  const leads: LeadRecord[] = [
    {
      id: 'ld-001',
      leadCode: 'LD-001',
      contactName: 'Julian Mercer',
      businessName: 'Meridian Architecture',
      email: 'julian@meridianarch.example',
      phone: '+1 (555) 301-8801',
      serviceInterested: 'Brand & Digital Platform',
      leadSource: 'LinkedIn',
      estimatedDealValue: 45000,
      assignedEmployeeId: 'emp-002',
      assignedEmployeeName: 'Maya Lin',
      expectedClosingDate: '2027-01-20',
      priority: 'High',
      status: 'Qualified',
      notes: 'Requested scope breakdown for website & 3D showcase.',
      nextFollowUpDate: '2026-12-18',
      convertedClientId: null,
      convertedAt: null,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'ld-002',
      leadCode: 'LD-002',
      contactName: 'Clara Voss',
      businessName: 'Atelier Voss',
      email: 'clara@ateliervoss.example',
      phone: '+1 (555) 301-8802',
      serviceInterested: 'Social Media & Content',
      leadSource: 'Referral',
      estimatedDealValue: 18000,
      assignedEmployeeId: 'emp-004',
      assignedEmployeeName: 'Elena Vance',
      expectedClosingDate: '2027-01-10',
      priority: 'Medium',
      status: 'New',
      notes: 'Initial discovery call pending.',
      nextFollowUpDate: '2026-12-17',
      convertedClientId: null,
      convertedAt: null,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'ld-003',
      leadCode: 'LD-003',
      contactName: 'Devon Brooks',
      businessName: 'Helios Energy Tech',
      email: 'devon@heliosenergy.example',
      phone: '+1 (555) 301-8803',
      serviceInterested: 'AI Workflow Automation',
      leadSource: 'Outbound',
      estimatedDealValue: 62000,
      assignedEmployeeId: 'emp-003',
      assignedEmployeeName: 'Arjun Rao',
      expectedClosingDate: '2026-12-30',
      priority: 'Urgent',
      status: 'Proposal Sent',
      notes: 'Proposal v2 delivered; awaiting procurement review.',
      nextFollowUpDate: '2026-12-16',
      convertedClientId: null,
      convertedAt: null,
      createdAt: now,
      updatedAt: now,
    },
  ];

  const leadActivities: LeadActivityRecord[] = [
    {
      id: 'lact-001',
      leadId: 'ld-001',
      actorId: 'emp-002',
      actorName: 'Maya Lin',
      activityType: 'Qualification Call',
      summary: 'Qualified budget and Q1 timeline with Julian Mercer.',
      createdAt: now,
    },
    {
      id: 'lact-002',
      leadId: 'ld-003',
      actorId: 'emp-003',
      actorName: 'Arjun Rao',
      activityType: 'Proposal Sent',
      summary: 'Delivered AI Workflow Automation architecture proposal.',
      createdAt: now,
    },
  ];

  const projects: CrmProjectRecord[] = [
    {
      id: 'prj-001',
      projectCode: 'PRJ-101',
      name: 'Brand & Digital Platform Architecture',
      clientId: 'cl-001',
      clientName: 'Vanguard Retail Group',
      description: 'End-to-end brand system, responsive web architecture, and CMS setup.',
      category: 'Digital & Brand',
      projectManagerId: 'emp-002',
      projectManagerName: 'Maya Lin',
      startDate: '2026-11-01',
      deadline: '2026-12-28',
      estimatedBudget: 40000,
      agreedValue: 55000,
      priority: 'High',
      status: 'In Progress',
      computedProgress: 50,
      notes: 'Flagship delivery.',
      archivedAt: null,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'prj-002',
      projectCode: 'PRJ-102',
      name: 'AI Workflow Automation Pilot',
      clientId: 'cl-002',
      clientName: 'Nexus AI Systems',
      description: 'Automated lead triage and internal reporting pipeline integration.',
      category: 'AI & Automation',
      projectManagerId: 'emp-003',
      projectManagerName: 'Arjun Rao',
      startDate: '2026-11-15',
      deadline: '2027-01-14',
      estimatedBudget: 30000,
      agreedValue: 42000,
      priority: 'High',
      status: 'In Progress',
      computedProgress: 50,
      archivedAt: null,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'prj-003',
      projectCode: 'PRJ-103',
      name: 'Q4 Social Content Retainer',
      clientId: 'cl-003',
      clientName: 'Solstice Hospitality',
      description: 'Full Q4 social campaign assets, reels, and editorial calendar.',
      category: 'Social & Content',
      projectManagerId: 'emp-004',
      projectManagerName: 'Elena Vance',
      startDate: '2026-10-01',
      deadline: '2026-12-10',
      estimatedBudget: 15000,
      agreedValue: 22000,
      priority: 'Medium',
      status: 'Completed',
      computedProgress: 100,
      archivedAt: null,
      createdAt: now,
      updatedAt: now,
    },
  ];

  const projectMembers: ProjectMemberRecord[] = [
    {
      id: 'pm-001',
      projectId: 'prj-001',
      employeeId: 'emp-002',
      employeeName: 'Maya Lin',
      designation: 'Head of Operations',
      responsibility: 'Project Manager',
      assignedAt: now,
    },
    {
      id: 'pm-002',
      projectId: 'prj-001',
      employeeId: 'emp-004',
      employeeName: 'Elena Vance',
      designation: 'Brand & Social Producer',
      responsibility: 'Brand & Creative Lead',
      assignedAt: now,
    },
    {
      id: 'pm-003',
      projectId: 'prj-002',
      employeeId: 'emp-003',
      employeeName: 'Arjun Rao',
      designation: 'Senior AI Systems Architect',
      responsibility: 'Lead Architect',
      assignedAt: now,
    },
  ];

  const milestones: ProjectMilestoneRecord[] = [
    {
      id: 'ms-001',
      projectId: 'prj-001',
      name: 'Brand Identity & Design Tokens',
      description: 'Approve typography, colour system, and component primitives.',
      startDate: '2026-11-01',
      dueDate: '2026-11-25',
      ownerId: 'emp-004',
      ownerName: 'Elena Vance',
      status: 'Completed',
      completionDate: '2026-11-24',
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'ms-002',
      projectId: 'prj-001',
      name: 'Production Web Launch',
      description: 'Deploy production storefront and CMS.',
      startDate: '2026-11-26',
      dueDate: '2026-12-28',
      ownerId: 'emp-002',
      ownerName: 'Maya Lin',
      status: 'In Progress',
      completionDate: null,
      createdAt: now,
      updatedAt: now,
    },
  ];

  const deliverables: ProjectDeliverableRecord[] = [
    {
      id: 'del-001',
      projectId: 'prj-001',
      projectName: 'Brand & Digital Platform Architecture',
      clientId: 'cl-001',
      clientName: 'Vanguard Retail Group',
      name: 'Executive Brand Guidelines v2',
      description: 'Complete visual & digital usage specification.',
      assignedEmployeeId: 'emp-004',
      assignedEmployeeName: 'Elena Vance',
      dueDate: '2026-12-20',
      currentVersion: 2,
      attachmentRef: 'vanguard-brand-guidelines-v2.pdf',
      reviewStatus: 'Client Review',
      approvalStatus: 'Pending',
      createdAt: now,
      updatedAt: now,
    },
  ];

  const deliverableVersions: DeliverableVersionRecord[] = [
    {
      id: 'dv-001',
      deliverableId: 'del-001',
      versionNumber: 1,
      attachmentRef: 'vanguard-brand-guidelines-v1.pdf',
      notes: 'Initial draft',
      submittedBy: 'emp-004',
      isApprovedSnapshot: false,
      createdAt: now,
    },
    {
      id: 'dv-002',
      deliverableId: 'del-001',
      versionNumber: 2,
      attachmentRef: 'vanguard-brand-guidelines-v2.pdf',
      notes: 'Refined typography & packaging specs',
      submittedBy: 'emp-004',
      isApprovedSnapshot: false,
      createdAt: now,
    },
  ];

  const meetings: MeetingRecord[] = [
    {
      id: 'mtg-001',
      title: 'Client Architecture Review — Vanguard Retail',
      clientId: 'cl-001',
      clientName: 'Vanguard Retail Group',
      projectId: 'prj-001',
      projectName: 'Brand & Digital Platform Architecture',
      meetingDate: today,
      startTime: '13:30',
      endTime: '14:15',
      meetingType: 'Client Meeting',
      locationOrLink: 'Video Conference',
      organizerId: 'emp-002',
      organizerName: 'Maya Lin',
      participantIds: ['emp-002', 'emp-004'],
      agenda: 'Walkthrough of Phase 01 UI foundation and Brand Guidelines v2.',
      notes: 'Client requested minor spacing polish on hero section.',
      decisions: 'Proceed with Brand Guidelines v2 approval.',
      status: 'Scheduled',
      createdAt: now,
      updatedAt: now,
    },
  ];

  const approvals: ClientApprovalRecord[] = [
    {
      id: 'app-001',
      clientId: 'cl-001',
      clientName: 'Vanguard Retail Group',
      projectId: 'prj-001',
      projectName: 'Brand & Digital Platform Architecture',
      deliverableId: 'del-001',
      milestoneId: null,
      approvalType: 'Design Approval',
      title: 'Executive Brand Guidelines v2 Sign-off',
      submittedVersion: 2,
      submittedBy: 'emp-004',
      submittedByName: 'Elena Vance',
      submittedAt: now,
      reviewedBy: null,
      reviewedAt: null,
      status: 'Pending',
      clientComments: '',
      createdAt: now,
      updatedAt: now,
    },
  ];

  const approvalHistory: ClientApprovalHistoryRecord[] = [
    {
      id: 'ah-001',
      approvalId: 'app-001',
      actorName: 'Elena Vance',
      action: 'Submitted v2',
      comments: 'Ready for client review.',
      createdAt: now,
    },
  ];

  return {
    clients,
    leads,
    leadActivities,
    projects,
    projectMembers,
    milestones,
    deliverables,
    deliverableVersions,
    meetings,
    approvals,
    approvalHistory,
  };
}

export function readCrmDb(): CrmDatabase {
  if (process.env.NODE_ENV === 'production') {
    throw new Error('Local JSON CRM store is unconditionally disabled in production.');
  }
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(DATA_FILE)) {
    const seed = buildInitialCrmSeed();
    fs.writeFileSync(DATA_FILE, JSON.stringify(seed, null, 2), 'utf8');
    return seed;
  }
  return JSON.parse(fs.readFileSync(DATA_FILE, 'utf8')) as CrmDatabase;
}

export function writeCrmDb(db: CrmDatabase): void {
  if (process.env.NODE_ENV === 'production') {
    throw new Error('Local JSON CRM store is unconditionally disabled in production.');
  }
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  fs.writeFileSync(DATA_FILE, JSON.stringify(db, null, 2), 'utf8');
}
