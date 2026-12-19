import fs from 'node:fs';
import path from 'node:path';
import type {
  ContentApprovalHistoryRecord,
  ContentIdeaRecord,
  ContentItemRecord,
  ContentVersionRecord,
  MarketingAssetRecord,
  MarketingCampaignRecord,
  PublishingAttemptRecord,
  ShootPlanRecord,
  SocialAccountRecord,
} from '@/types/phase06';

export interface MarketingDbState {
  accounts: SocialAccountRecord[];
  campaigns: MarketingCampaignRecord[];
  contentItems: ContentItemRecord[];
  shoots: ShootPlanRecord[];
  ideas: ContentIdeaRecord[];
  assets: MarketingAssetRecord[];
  publishingAttempts: PublishingAttemptRecord[];
  contentVersions: ContentVersionRecord[];
  approvalHistory: ContentApprovalHistoryRecord[];
  auditLogs: {
    id: string;
    entityType: string;
    entityId: string;
    actorName: string;
    action: string;
    details?: string;
    createdAt: string;
  }[];
}

const DATA_DIR = path.join(process.cwd(), 'data');
const DB_FILE = path.join(DATA_DIR, 'auraos-marketing.json');

function assertDevStoreAllowed() {
  if (process.env.NODE_ENV === 'production') {
    throw new Error('FORBIDDEN_DEV_STORE:Marketing JSON store is unconditionally disabled in production.');
  }
}

function seedMarketingDb(): MarketingDbState {
  const now = new Date().toISOString();

  const accounts: SocialAccountRecord[] = [
    {
      id: 'soc-aura-ig',
      accountScope: 'Aura Built',
      clientId: null,
      clientName: null,
      platform: 'Instagram',
      accountType: 'Business',
      handle: '@aurabuilt.in',
      displayName: 'Aura Built Official',
      profileUrl: 'https://instagram.com/aurabuilt.in',
      followersCount: 18400,
      followerGrowth30d: 1240,
      reach30d: 142000,
      impressions30d: 215000,
      engagementRate: 4.8,
      syncSource: 'SEEDED',
      lastSyncedAt: null,
      analyticsStatus: 'SEEDED',
      status: 'Active',
      assignedManagerId: 'emp-002',
      assignedManagerName: 'Maya Lin',
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'soc-aura-li',
      accountScope: 'Aura Built',
      clientId: null,
      clientName: null,
      platform: 'LinkedIn',
      accountType: 'Company Page',
      handle: 'aura-built',
      displayName: 'Aura Built Digital & AI',
      profileUrl: 'https://linkedin.com/company/aura-built',
      followersCount: 9200,
      followerGrowth30d: 610,
      reach30d: 68500,
      impressions30d: 112000,
      engagementRate: 5.2,
      syncSource: 'SEEDED',
      lastSyncedAt: null,
      analyticsStatus: 'SEEDED',
      status: 'Active',
      assignedManagerId: 'emp-002',
      assignedManagerName: 'Maya Lin',
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'soc-aura-yt',
      accountScope: 'Aura Built',
      clientId: null,
      clientName: null,
      platform: 'YouTube',
      accountType: 'Brand Channel',
      handle: '@AuraBuiltAI',
      displayName: 'Aura Built Studio',
      profileUrl: 'https://youtube.com/@AuraBuiltAI',
      followersCount: 5400,
      followerGrowth30d: 430,
      reach30d: 52000,
      impressions30d: 89000,
      engagementRate: 6.1,
      syncSource: 'SEEDED',
      lastSyncedAt: null,
      analyticsStatus: 'SEEDED',
      status: 'Active',
      assignedManagerId: 'emp-004',
      assignedManagerName: 'Elena Vance',
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'soc-cli-001-ig',
      accountScope: 'Client',
      clientId: 'cli-001',
      clientName: 'Vanguard Retail Group',
      platform: 'Instagram',
      accountType: 'Business',
      handle: '@vanguardretail.in',
      displayName: 'Vanguard Retail',
      followersCount: 42500,
      followerGrowth30d: 2850,
      reach30d: 310000,
      impressions30d: 495000,
      engagementRate: 5.4,
      syncSource: 'SEEDED',
      lastSyncedAt: null,
      analyticsStatus: 'SEEDED',
      status: 'Active',
      assignedManagerId: 'emp-002',
      assignedManagerName: 'Maya Lin',
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'soc-cli-001-fb',
      accountScope: 'Client',
      clientId: 'cli-001',
      clientName: 'Vanguard Retail Group',
      platform: 'Facebook',
      accountType: 'Page',
      handle: 'VanguardRetailOfficial',
      displayName: 'Vanguard Retail Group',
      followersCount: 28900,
      followerGrowth30d: 920,
      reach30d: 185000,
      impressions30d: 260000,
      engagementRate: 3.6,
      syncSource: 'SEEDED',
      lastSyncedAt: null,
      analyticsStatus: 'SEEDED',
      status: 'Active',
      assignedManagerId: 'emp-004',
      assignedManagerName: 'Elena Vance',
      createdAt: now,
      updatedAt: now,
    },
  ];

  const campaigns: MarketingCampaignRecord[] = [
    {
      id: 'cmp-001',
      campaignCode: 'CMP-101',
      accountScope: 'Aura Built',
      clientId: null,
      clientName: null,
      campaignName: 'AuraOS Q4 Product Showcase',
      objective: 'Inbound B2B Agency Leads',
      platforms: ['Instagram', 'LinkedIn', 'YouTube'],
      startDate: '2026-12-01',
      endDate: '2026-12-31',
      budgetInr: 45000,
      status: 'Active',
      ownerId: 'emp-002',
      ownerName: 'Maya Lin',
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'cmp-002',
      campaignCode: 'CMP-102',
      accountScope: 'Client',
      clientId: 'cli-001',
      clientName: 'Vanguard Retail Group',
      projectId: 'prj-001',
      projectName: 'Brand & Digital Platform Architecture',
      campaignName: 'Winter Festive Collection Launch',
      objective: 'Footfall & Festive Engagement',
      platforms: ['Instagram', 'Facebook'],
      startDate: '2026-12-05',
      endDate: '2027-01-10',
      budgetInr: 120000,
      status: 'Active',
      ownerId: 'emp-002',
      ownerName: 'Maya Lin',
      createdAt: now,
      updatedAt: now,
    },
  ];

  const contentItems: ContentItemRecord[] = [
    {
      id: 'cnt-001',
      contentCode: 'CNT-101',
      accountScope: 'Client',
      clientId: 'cli-001',
      clientName: 'Vanguard Retail Group',
      projectId: 'prj-001',
      campaignId: 'cmp-002',
      accountId: 'soc-cli-001-ig',
      title: 'Festive Silk Collection Reveal Reel',
      contentType: 'Reel',
      platform: 'Instagram',
      caption: 'Step into the festive season with our curated collection.',
      hashtags: '#FestiveStyle #VanguardRetail #AuraBuilt',
      scheduledDate: '2026-12-18',
      scheduledTime: '18:30',
      deadlineDate: '2026-12-17',
      status: 'Client Approval',
      assignedCreatorId: 'emp-004',
      assignedCreatorName: 'Elena Vance',
      reach: 0,
      impressions: 0,
      engagements: 0,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'cnt-002',
      contentCode: 'CNT-102',
      accountScope: 'Aura Built',
      clientId: null,
      clientName: null,
      campaignId: 'cmp-001',
      accountId: 'soc-aura-li',
      title: 'How AI Workflows Cut Agency Turnaround by 40%',
      contentType: 'Carousel',
      platform: 'LinkedIn',
      caption: 'Inside Aura Built’s internal operating system.',
      hashtags: '#AI #DigitalAgency #AuraOS',
      scheduledDate: '2026-12-16',
      scheduledTime: '10:00',
      deadlineDate: '2026-12-15',
      status: 'Scheduled',
      assignedCreatorId: 'emp-002',
      assignedCreatorName: 'Maya Lin',
      reach: 0,
      impressions: 0,
      engagements: 0,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'cnt-003',
      contentCode: 'CNT-103',
      accountScope: 'Client',
      clientId: 'cli-001',
      clientName: 'Vanguard Retail Group',
      campaignId: 'cmp-002',
      accountId: 'soc-cli-001-ig',
      title: 'Weekend Store Walkthrough Highlights',
      contentType: 'Reel',
      platform: 'Instagram',
      caption: 'Highlights from this weekend’s showcase.',
      hashtags: '#WeekendVibes #Retail',
      scheduledDate: '2026-12-10',
      scheduledTime: '19:00',
      status: 'Published',
      assignedCreatorId: 'emp-004',
      assignedCreatorName: 'Elena Vance',
      publishedUrl: 'https://instagram.com/reel/example-103',
      reach: 64200,
      impressions: 98400,
      engagements: 4120,
      createdAt: now,
      updatedAt: now,
    },
  ];

  const shoots: ShootPlanRecord[] = [
    {
      id: 'sht-001',
      shootCode: 'SHT-101',
      accountScope: 'Client',
      clientId: 'cli-001',
      clientName: 'Vanguard Retail Group',
      projectId: 'prj-001',
      title: 'Festive Lookbook & Reel Shoot',
      shootDate: '2026-12-19',
      startTime: '10:00',
      endTime: '15:00',
      location: 'Vanguard Flagship Store, Banjara Hills',
      leadId: 'emp-002',
      leadName: 'Maya Lin',
      crewNames: ['Elena Vance', 'Noah Sterling'],
      equipmentNotes: 'Sony FX3, 24-70mm GM II, Ronin RS4, 2x Aputure 300d',
      shotList: ['Entrance hero pan', 'Model outfit transitions', 'Store ambiance B-roll'],
      status: 'Confirmed',
      createdAt: now,
      updatedAt: now,
    },
  ];

  const ideas: ContentIdeaRecord[] = [
    {
      id: 'idea-001',
      accountScope: 'Aura Built',
      clientId: null,
      clientName: null,
      title: 'Behind the Scenes: 60s Agency Morning Standup',
      hook: 'What does running an AI-first creative agency actually look like at 9 AM?',
      format: 'Reel',
      platform: 'Instagram',
      tags: ['BTS', 'Culture', 'Agency'],
      status: 'Shortlisted',
      createdById: 'emp-004',
      createdByName: 'Elena Vance',
      createdAt: now,
    },
    {
      id: 'idea-002',
      accountScope: 'Client',
      clientId: 'cli-001',
      clientName: 'Vanguard Retail Group',
      title: '3 Festive Outfit Pairings Under ₹5,000',
      hook: 'Looking to upgrade your festive wardrobe without breaking the bank?',
      format: 'Carousel',
      platform: 'Instagram',
      tags: ['Styling', 'Festive', 'Shopping'],
      status: 'New',
      createdById: 'emp-002',
      createdByName: 'Maya Lin',
      createdAt: now,
    },
  ];

  const assets: MarketingAssetRecord[] = [
    {
      id: 'ast-001',
      accountScope: 'Aura Built',
      clientId: null,
      clientName: null,
      assetName: 'Aura Built 2026 Brand Kit & Fonts',
      assetType: 'Brand Kit',
      fileRef: 'assets/aura-built/brand-kit-2026.zip',
      versionLabel: 'v2.1',
      uploadedByName: 'Maya Lin',
      createdAt: now,
    },
    {
      id: 'ast-002',
      accountScope: 'Client',
      clientId: 'cli-001',
      clientName: 'Vanguard Retail Group',
      projectId: 'prj-001',
      assetName: 'Festive Reel Master Cut 4K',
      assetType: 'Video',
      fileRef: 'assets/vanguard/festive-reel-v1.mp4',
      versionLabel: 'v1.0',
      uploadedByName: 'Elena Vance',
      createdAt: now,
    },
  ];

  const contentVersions: ContentVersionRecord[] = contentItems.map((c) => ({
    id: `cver-init-${c.id}`,
    contentId: c.id,
    versionNumber: 1,
    caption: c.caption,
    hashtags: c.hashtags,
    contentType: c.contentType,
    mediaRef: c.mediaRef ?? null,
    changeSummary: 'Initial version',
    createdById: c.assignedCreatorId ?? null,
    createdByName: c.assignedCreatorName || 'System',
    createdAt: now,
  }));

  return {
    accounts,
    campaigns,
    contentItems,
    shoots,
    ideas,
    assets,
    publishingAttempts: [],
    contentVersions,
    approvalHistory: [],
    auditLogs: [],
  };
}

export function readMarketingDb(): MarketingDbState {
  assertDevStoreAllowed();
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
  if (!fs.existsSync(DB_FILE)) {
    const initial = seedMarketingDb();
    fs.writeFileSync(DB_FILE, JSON.stringify(initial, null, 2), 'utf8');
    return initial;
  }
  const raw = fs.readFileSync(DB_FILE, 'utf8');
  const parsed = JSON.parse(raw) as MarketingDbState;
  parsed.publishingAttempts = parsed.publishingAttempts || [];
  parsed.contentVersions = parsed.contentVersions || [];
  parsed.approvalHistory = parsed.approvalHistory || [];
  return parsed;
}

export function writeMarketingDb(state: MarketingDbState): void {
  assertDevStoreAllowed();
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.writeFileSync(DB_FILE, JSON.stringify(state, null, 2), 'utf8');
}
