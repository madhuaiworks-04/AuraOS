export type AccountScope = 'Aura Built' | 'Client';

export type SocialPlatform = 'Instagram' | 'Facebook' | 'LinkedIn' | 'YouTube' | 'X' | 'Other';

export type SocialAccountStatus = 'Active' | 'Paused' | 'Disconnected';

export type AnalyticsSyncSource = 'SEEDED' | 'MANUAL' | 'OAUTH_API' | 'NOT_SYNCED';

export interface SocialAccountRecord {
  id: string;
  accountScope: AccountScope;
  clientId?: string | null;
  clientName?: string | null;
  platform: SocialPlatform;
  accountType: string;
  handle: string;
  displayName: string;
  profileUrl?: string;
  followersCount: number;
  followerGrowth30d: number;
  reach30d: number;
  impressions30d: number;
  engagementRate: number;
  syncSource: AnalyticsSyncSource;
  lastSyncedAt?: string | null;
  analyticsStatus: AnalyticsSyncSource;
  status: SocialAccountStatus;
  assignedManagerId?: string | null;
  assignedManagerName?: string | null;
  createdAt: string;
  updatedAt: string;
}

export type CampaignStatus = 'Draft' | 'Active' | 'Paused' | 'Completed';

export interface MarketingCampaignRecord {
  id: string;
  campaignCode: string;
  accountScope: AccountScope;
  clientId?: string | null;
  clientName?: string | null;
  projectId?: string | null;
  projectName?: string | null;
  campaignName: string;
  objective: string;
  platforms: SocialPlatform[];
  startDate: string;
  endDate: string;
  budgetInr: number;
  status: CampaignStatus;
  ownerId?: string | null;
  ownerName?: string | null;
  createdAt: string;
  updatedAt: string;
}

export type ContentType =
  | 'Reel'
  | 'Carousel'
  | 'Static Post'
  | 'Story'
  | 'YouTube Video'
  | 'LinkedIn Article';

export type ContentStatus =
  | 'Idea'
  | 'In Production'
  | 'Internal Review'
  | 'Client Approval'
  | 'Approved'
  | 'Revision Requested'
  | 'Scheduled'
  | 'Published'
  | 'Cancelled';

export interface ContentItemRecord {
  id: string;
  contentCode: string;
  accountScope: AccountScope;
  clientId?: string | null;
  clientName?: string | null;
  projectId?: string | null;
  campaignId?: string | null;
  accountId?: string | null;
  title: string;
  contentType: ContentType;
  platform: SocialPlatform;
  caption: string;
  hashtags: string;
  mediaRef?: string;
  scheduledDate?: string | null;
  scheduledTime?: string | null;
  deadlineDate?: string | null;
  status: ContentStatus;
  assignedCreatorId?: string | null;
  assignedCreatorName?: string | null;
  approvalNotes?: string;
  publishedUrl?: string;
  reach: number;
  impressions: number;
  engagements: number;
  createdAt: string;
  updatedAt: string;
}

export type ShootStatus = 'Planned' | 'Confirmed' | 'In Progress' | 'Completed' | 'Cancelled';

export interface ShootPlanRecord {
  id: string;
  shootCode: string;
  accountScope: AccountScope;
  clientId?: string | null;
  clientName?: string | null;
  projectId?: string | null;
  title: string;
  shootDate: string;
  startTime: string;
  endTime: string;
  location: string;
  leadId?: string | null;
  leadName?: string | null;
  crewNames: string[];
  equipmentNotes: string;
  shotList: string[];
  status: ShootStatus;
  createdAt: string;
  updatedAt: string;
}

export type IdeaStatus = 'New' | 'Shortlisted' | 'Converted' | 'Archived';

export interface ContentIdeaRecord {
  id: string;
  accountScope: AccountScope;
  clientId?: string | null;
  clientName?: string | null;
  title: string;
  hook: string;
  format: ContentType;
  platform: SocialPlatform;
  tags: string[];
  status: IdeaStatus;
  createdById?: string | null;
  createdByName?: string | null;
  createdAt: string;
}

export interface MarketingAssetRecord {
  id: string;
  accountScope: AccountScope;
  clientId?: string | null;
  clientName?: string | null;
  projectId?: string | null;
  assetName: string;
  assetType: 'Video' | 'Image' | 'Design File' | 'Brand Kit' | 'Copy Deck';
  fileRef: string;
  versionLabel: string;
  uploadedByName?: string | null;
  createdAt: string;
}

export interface MarketingAnalyticsSlice {
  totalAccounts: number;
  activeCampaigns: number;
  contentThisMonth: number;
  awaitingApproval: number;
  scheduledPosts: number;
  publishedPosts: number;
  pendingShoots: number;
  totalReach: number;
  totalImpressions: number;
  avgEngagementRate: number;
  followerGrowth: number;
  syncSource: AnalyticsSyncSource;
  lastSyncedAt?: string | null;
}

export interface PublishingAttemptRecord {
  id: string;
  contentId: string;
  platform: SocialPlatform;
  publishingMethod: 'MANUAL' | 'PLATFORM_API';
  attemptStatus: 'Succeeded' | 'Failed' | 'Rejected';
  externalPostId?: string | null;
  attemptedById?: string | null;
  attemptedByName: string;
  attemptedAt: string;
  completedAt?: string | null;
  errorMessage?: string | null;
  idempotencyKey: string;
}

export interface ContentVersionRecord {
  id: string;
  contentId: string;
  versionNumber: number;
  caption: string;
  hashtags: string;
  contentType: ContentType;
  mediaRef?: string | null;
  changeSummary: string;
  createdById?: string | null;
  createdByName: string;
  createdAt: string;
}

export interface ContentApprovalHistoryRecord {
  id: string;
  contentId: string;
  actorId?: string | null;
  actorName: string;
  decision: string;
  notes?: string | null;
  createdAt: string;
}
