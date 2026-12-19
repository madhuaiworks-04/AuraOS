import crypto from 'node:crypto';
import type { EmployeeProfile } from '@/types/aura';
import type {
  AccountScope,
  AnalyticsSyncSource,
  CampaignStatus,
  ContentApprovalHistoryRecord,
  ContentIdeaRecord,
  ContentItemRecord,
  ContentStatus,
  ContentType,
  ContentVersionRecord,
  MarketingAnalyticsSlice,
  MarketingAssetRecord,
  MarketingCampaignRecord,
  PublishingAttemptRecord,
  ShootPlanRecord,
  ShootStatus,
  SocialAccountRecord,
  SocialPlatform,
} from '@/types/phase06';
import { readMarketingDb, writeMarketingDb } from './marketing-store';
import { listClientsRepo, listProjectsBundleRepo } from './crm-repo';
import {
  getSupabaseAdminClient,
  isSupabaseAdminConfigured,
  isSupabaseConfigured,
} from '@/lib/supabase/client';
import { isProductionEnv } from './auth-crypto';
import { isManagerOrAbove } from '@/lib/auth/rbac';

export function assertPersistenceReady(): void {
  if (isProductionEnv() && (!isSupabaseConfigured() || !isSupabaseAdminConfigured())) {
    throw new Error(
      'SERVICE_UNAVAILABLE:Production marketing persistence requires full Supabase configuration.'
    );
  }
}

let devLock: Promise<void> = Promise.resolve();
export async function withMarketingDevLock<T>(fn: () => Promise<T> | T): Promise<T> {
  const prev = devLock;
  let release!: () => void;
  devLock = new Promise<void>((res) => {
    release = res;
  });
  await prev;
  try {
    return await fn();
  } finally {
    release();
  }
}

/* eslint-disable @typescript-eslint/no-explicit-any */
function mapAccountRow(r: any): SocialAccountRecord {
  return {
    id: r.id,
    accountScope: r.account_scope,
    clientId: r.client_id ?? null,
    clientName: r.client_name ?? null,
    platform: r.platform,
    accountType: r.account_type,
    handle: r.handle,
    displayName: r.display_name,
    profileUrl: r.profile_url ?? undefined,
    followersCount: Number(r.followers_count ?? 0),
    followerGrowth30d: Number(r.follower_growth_30d ?? 0),
    reach30d: Number(r.reach_30d ?? 0),
    impressions30d: Number(r.impressions_30d ?? 0),
    engagementRate: Number(r.engagement_rate ?? 0),
    syncSource: (r.sync_source as AnalyticsSyncSource) || 'NOT_SYNCED',
    lastSyncedAt: r.last_synced_at ?? null,
    analyticsStatus: (r.analytics_status as AnalyticsSyncSource) || 'NOT_SYNCED',
    status: r.status,
    assignedManagerId: r.assigned_manager_id ?? null,
    assignedManagerName: r.assigned_manager_name ?? null,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  };
}

function mapCampaignRow(r: any): MarketingCampaignRecord {
  return {
    id: r.id,
    campaignCode: r.campaign_code,
    accountScope: r.account_scope,
    clientId: r.client_id ?? null,
    clientName: r.client_name ?? null,
    projectId: r.project_id ?? null,
    projectName: r.project_name ?? null,
    campaignName: r.campaign_name,
    objective: r.objective,
    platforms: Array.isArray(r.platforms) ? r.platforms : [],
    startDate: r.start_date,
    endDate: r.end_date,
    budgetInr: Number(r.budget_inr ?? 0),
    status: r.status,
    ownerId: r.owner_id ?? null,
    ownerName: r.owner_name ?? null,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  };
}

function mapContentRow(r: any): ContentItemRecord {
  return {
    id: r.id,
    contentCode: r.content_code,
    accountScope: r.account_scope,
    clientId: r.client_id ?? null,
    clientName: r.client_name ?? null,
    projectId: r.project_id ?? null,
    campaignId: r.campaign_id ?? null,
    accountId: r.account_id ?? null,
    title: r.title,
    contentType: r.content_type,
    platform: r.platform,
    caption: r.caption ?? '',
    hashtags: r.hashtags ?? '',
    mediaRef: r.media_ref ?? undefined,
    scheduledDate: r.scheduled_date ?? null,
    scheduledTime: r.scheduled_time ?? null,
    deadlineDate: r.deadline_date ?? null,
    status: r.status,
    assignedCreatorId: r.assigned_creator_id ?? null,
    assignedCreatorName: r.assigned_creator_name ?? null,
    approvalNotes: r.approval_notes ?? undefined,
    publishedUrl: r.published_url ?? undefined,
    reach: Number(r.reach ?? 0),
    impressions: Number(r.impressions ?? 0),
    engagements: Number(r.engagements ?? 0),
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  };
}

function mapShootRow(r: any): ShootPlanRecord {
  return {
    id: r.id,
    shootCode: r.shoot_code,
    accountScope: r.account_scope,
    clientId: r.client_id ?? null,
    clientName: r.client_name ?? null,
    projectId: r.project_id ?? null,
    title: r.title,
    shootDate: r.shoot_date,
    startTime: r.start_time,
    endTime: r.end_time,
    location: r.location,
    leadId: r.lead_id ?? null,
    leadName: r.lead_name ?? null,
    crewNames: Array.isArray(r.crew_names) ? r.crew_names : [],
    equipmentNotes: r.equipment_notes ?? '',
    shotList: Array.isArray(r.shot_list) ? r.shot_list : [],
    status: r.status,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  };
}

function mapIdeaRow(r: any): ContentIdeaRecord {
  return {
    id: r.id,
    accountScope: r.account_scope,
    clientId: r.client_id ?? null,
    clientName: r.client_name ?? null,
    title: r.title,
    hook: r.hook ?? '',
    format: r.format,
    platform: r.platform,
    tags: Array.isArray(r.tags) ? r.tags : [],
    status: r.status,
    createdById: r.created_by_id ?? null,
    createdByName: r.created_by_name ?? null,
    createdAt: r.created_at,
  };
}

function mapAssetRow(r: any): MarketingAssetRecord {
  return {
    id: r.id,
    accountScope: r.account_scope,
    clientId: r.client_id ?? null,
    clientName: r.client_name ?? null,
    projectId: r.project_id ?? null,
    assetName: r.asset_name,
    assetType: r.asset_type,
    fileRef: r.file_ref,
    versionLabel: r.version_label ?? 'v1.0',
    uploadedByName: r.uploaded_by_name ?? null,
    createdAt: r.created_at,
  };
}

function mapVersionRow(r: any): ContentVersionRecord {
  return {
    id: r.id,
    contentId: r.content_id,
    versionNumber: Number(r.version_number),
    caption: r.caption ?? '',
    hashtags: r.hashtags ?? '',
    contentType: r.content_type,
    mediaRef: r.media_ref ?? null,
    changeSummary: r.change_summary ?? '',
    createdById: r.created_by ?? null,
    createdByName: r.created_by_name ?? 'System',
    createdAt: r.created_at,
  };
}

function mapApprovalRow(r: any): ContentApprovalHistoryRecord {
  return {
    id: r.id,
    contentId: r.content_id,
    actorId: r.actor_id ?? null,
    actorName: r.actor_name,
    decision: r.decision,
    notes: r.notes ?? null,
    createdAt: r.created_at,
  };
}

function mapAttemptRow(r: any): PublishingAttemptRecord {
  return {
    id: r.id,
    contentId: r.content_id,
    platform: r.platform,
    publishingMethod: r.publishing_method,
    attemptStatus: r.attempt_status,
    externalPostId: r.external_post_id ?? null,
    attemptedById: r.attempted_by ?? null,
    attemptedByName: r.attempted_by_name,
    attemptedAt: r.attempted_at,
    completedAt: r.completed_at ?? null,
    errorMessage: r.error_message ?? null,
    idempotencyKey: r.idempotency_key,
  };
}
/* eslint-enable @typescript-eslint/no-explicit-any */

function mapSupabaseErr(error: { code?: string; message: string }, fallback: string): Error {
  if (error.code === '23505') return new Error(`CONFLICT:${fallback}`);
  if (error.message.includes('CONFLICT:')) return new Error(error.message);
  if (error.message.includes('NOT_FOUND:')) return new Error(error.message);
  if (error.message.includes('BAD_REQUEST:')) return new Error(error.message);
  return new Error(error.message || fallback);
}

function buildAnalyticsSlice(
  accounts: SocialAccountRecord[],
  campaigns: MarketingCampaignRecord[],
  contentItems: ContentItemRecord[],
  shoots: ShootPlanRecord[]
): MarketingAnalyticsSlice {
  const nowMonth = new Date().toISOString().slice(0, 7);
  const totalReach = accounts.reduce((s, a) => s + a.reach30d, 0);
  const totalImpressions = accounts.reduce((s, a) => s + a.impressions30d, 0);
  const avgEngagementRate =
    accounts.length > 0
      ? Math.round((accounts.reduce((s, a) => s + a.engagementRate, 0) / accounts.length) * 100) / 100
      : 0;
  const followerGrowth = accounts.reduce((s, a) => s + a.followerGrowth30d, 0);

  const hasSeeded = accounts.some((a) => a.syncSource === 'SEEDED');
  const hasOauth = accounts.some((a) => a.syncSource === 'OAUTH_API');
  const syncSource: AnalyticsSyncSource = hasSeeded
    ? 'SEEDED'
    : hasOauth
      ? 'OAUTH_API'
      : accounts.some((a) => a.syncSource === 'MANUAL')
        ? 'MANUAL'
        : 'NOT_SYNCED';
  const syncedTimestamps = accounts
    .map((a) => a.lastSyncedAt)
    .filter((v): v is string => Boolean(v))
    .sort();
  const lastSyncedAt = syncedTimestamps.length > 0 ? syncedTimestamps[syncedTimestamps.length - 1] : null;

  return {
    totalAccounts: accounts.length,
    activeCampaigns: campaigns.filter((c) => c.status === 'Active').length,
    contentThisMonth: contentItems.filter((c) => c.createdAt.startsWith(nowMonth)).length,
    awaitingApproval: contentItems.filter(
      (c) => c.status === 'Internal Review' || c.status === 'Client Approval'
    ).length,
    scheduledPosts: contentItems.filter((c) => c.status === 'Scheduled').length,
    publishedPosts: contentItems.filter((c) => c.status === 'Published').length,
    pendingShoots: shoots.filter((s) => s.status === 'Planned' || s.status === 'Confirmed').length,
    totalReach,
    totalImpressions,
    avgEngagementRate,
    followerGrowth,
    syncSource,
    lastSyncedAt,
  };
}

export async function getMarketingOverviewRepo(actor?: EmployeeProfile) {
  assertPersistenceReady();
  const [accounts, campaigns, contentItems, shoots] = await Promise.all([
    listSocialAccountsRepo(undefined, actor),
    listCampaignsRepo(actor),
    listContentItemsRepo(actor),
    listShootsRepo(actor),
  ]);

  const auraAccounts = accounts.filter((a) => a.accountScope === 'Aura Built');
  const clientAccounts = accounts.filter((a) => a.accountScope === 'Client');

  const auraCampaigns = campaigns.filter((c) => c.accountScope === 'Aura Built');
  const clientCampaigns = campaigns.filter((c) => c.accountScope === 'Client');

  const auraContent = contentItems.filter((c) => c.accountScope === 'Aura Built');
  const clientContent = contentItems.filter((c) => c.accountScope === 'Client');

  const auraShoots = shoots.filter((s) => s.accountScope === 'Aura Built');
  const clientShoots = shoots.filter((s) => s.accountScope === 'Client');

  const clientIds = Array.from(new Set(clientAccounts.map((a) => a.clientId).filter(Boolean))) as string[];
  const byClient = clientIds.map((cid) => {
    const accs = clientAccounts.filter((a) => a.clientId === cid);
    const cmps = clientCampaigns.filter((c) => c.clientId === cid);
    const cnts = clientContent.filter((c) => c.clientId === cid);
    const shts = clientShoots.filter((s) => s.clientId === cid);
    return {
      clientId: cid,
      clientName: accs[0]?.clientName || 'Client',
      metrics: buildAnalyticsSlice(accs, cmps, cnts, shts),
    };
  });

  return {
    overall: buildAnalyticsSlice(accounts, campaigns, contentItems, shoots),
    auraBuilt: buildAnalyticsSlice(auraAccounts, auraCampaigns, auraContent, auraShoots),
    clients: buildAnalyticsSlice(clientAccounts, clientCampaigns, clientContent, clientShoots),
    byClient,
  };
}

export async function listSocialAccountsRepo(
  scope?: AccountScope,
  actor?: EmployeeProfile,
  clientId?: string
): Promise<SocialAccountRecord[]> {
  assertPersistenceReady();
  const admin = getSupabaseAdminClient();
  let rows: SocialAccountRecord[];
  if (admin) {
    let q = admin.from('social_accounts').select('*').order('created_at', { ascending: false });
    if (scope) q = q.eq('account_scope', scope);
    if (clientId) q = q.eq('client_id', clientId);
    const { data, error } = await q;
    if (error) throw mapSupabaseErr(error, 'Failed to fetch social accounts.');
    rows = (data ?? []).map(mapAccountRow);
  } else {
    rows = readMarketingDb().accounts.filter((a) => {
      if (scope && a.accountScope !== scope) return false;
      if (clientId && a.clientId !== clientId) return false;
      return true;
    });
  }

  if (actor && !isManagerOrAbove(actor.role)) {
    return rows.filter(
      (a) => a.accountScope === 'Aura Built' || a.assignedManagerId === actor.id
    );
  }
  return rows;
}

export async function createSocialAccountRepo(
  actor: EmployeeProfile,
  input: {
    accountScope: AccountScope;
    clientId?: string | null;
    platform: SocialPlatform;
    accountType?: string;
    handle: string;
    displayName: string;
    profileUrl?: string;
  }
): Promise<SocialAccountRecord> {
  assertPersistenceReady();
  if (input.accountScope === 'Client' && !input.clientId) {
    throw new Error('BAD_REQUEST:Client account must reference a valid clientId.');
  }
  if (input.accountScope === 'Aura Built' && input.clientId) {
    throw new Error('BAD_REQUEST:Aura Built account cannot be bound to a client.');
  }
  const handle = input.handle.trim();
  if (!handle || !input.displayName.trim()) {
    throw new Error('BAD_REQUEST:Handle and displayName are required.');
  }

  let clientName: string | null = null;
  if (input.clientId) {
    const clients = await listClientsRepo();
    const cli = clients.find((c) => c.id === input.clientId);
    if (!cli) throw new Error('NOT_FOUND:Client not found.');
    clientName = cli.companyName;
  }

  const admin = getSupabaseAdminClient();
  if (admin) {
    const { data, error } = await admin
      .from('social_accounts')
      .insert({
        account_scope: input.accountScope,
        client_id: input.accountScope === 'Client' ? input.clientId! : null,
        client_name: clientName,
        platform: input.platform,
        account_type: input.accountType?.trim() || 'Business',
        handle,
        display_name: input.displayName.trim(),
        profile_url: input.profileUrl?.trim() ?? null,
        sync_source: 'NOT_SYNCED',
        last_synced_at: null,
        analytics_status: 'NOT_SYNCED',
        assigned_manager_id: actor.id,
        assigned_manager_name: actor.fullName,
      })
      .select()
      .single();
    if (error) {
      throw mapSupabaseErr(error, 'A social account with this platform and handle already exists.');
    }
    return mapAccountRow(data);
  }

  return withMarketingDevLock(() => {
    const db = readMarketingDb();
    const dup = db.accounts.find(
      (a) => a.platform === input.platform && a.handle.toLowerCase() === handle.toLowerCase()
    );
    if (dup) {
      throw new Error('CONFLICT:A social account with this platform and handle already exists.');
    }

    const now = new Date().toISOString();
    const acc: SocialAccountRecord = {
      id: `soc-${crypto.randomUUID().slice(0, 8)}`,
      accountScope: input.accountScope,
      clientId: input.accountScope === 'Client' ? input.clientId! : null,
      clientName,
      platform: input.platform,
      accountType: input.accountType?.trim() || 'Business',
      handle,
      displayName: input.displayName.trim(),
      profileUrl: input.profileUrl?.trim(),
      followersCount: 0,
      followerGrowth30d: 0,
      reach30d: 0,
      impressions30d: 0,
      engagementRate: 0,
      syncSource: 'NOT_SYNCED',
      lastSyncedAt: null,
      analyticsStatus: 'NOT_SYNCED',
      status: 'Active',
      assignedManagerId: actor.id,
      assignedManagerName: actor.fullName,
      createdAt: now,
      updatedAt: now,
    };
    db.accounts.unshift(acc);
    db.auditLogs.unshift({
      id: `maud-${crypto.randomUUID().slice(0, 8)}`,
      entityType: 'social_account',
      entityId: acc.id,
      actorName: actor.fullName,
      action: 'CREATE_ACCOUNT',
      details: `${acc.accountScope}: ${acc.platform} (${acc.handle})`,
      createdAt: now,
    });
    writeMarketingDb(db);
    return acc;
  });
}

export async function listCampaignsRepo(
  actor?: EmployeeProfile,
  clientId?: string
): Promise<MarketingCampaignRecord[]> {
  assertPersistenceReady();
  const admin = getSupabaseAdminClient();
  let rows: MarketingCampaignRecord[];
  if (admin) {
    let q = admin.from('marketing_campaigns').select('*').order('created_at', { ascending: false });
    if (clientId) q = q.eq('client_id', clientId);
    const { data, error } = await q;
    if (error) throw mapSupabaseErr(error, 'Failed to fetch campaigns.');
    rows = (data ?? []).map(mapCampaignRow);
  } else {
    rows = readMarketingDb().campaigns.filter((c) => !clientId || c.clientId === clientId);
  }

  if (actor && !isManagerOrAbove(actor.role)) {
    return rows.filter((c) => c.accountScope === 'Aura Built' || c.ownerId === actor.id);
  }
  return rows;
}

export async function createCampaignRepo(
  actor: EmployeeProfile,
  input: {
    accountScope: AccountScope;
    clientId?: string | null;
    projectId?: string | null;
    campaignName: string;
    objective: string;
    platforms: SocialPlatform[];
    startDate: string;
    endDate: string;
    budgetInr: number;
  }
): Promise<MarketingCampaignRecord> {
  assertPersistenceReady();
  if (!input.campaignName.trim() || !input.objective.trim()) {
    throw new Error('BAD_REQUEST:Campaign name and objective are required.');
  }
  if (input.endDate < input.startDate) {
    throw new Error('BAD_REQUEST:endDate must be on or after startDate.');
  }
  if (input.accountScope === 'Client' && !input.clientId) {
    throw new Error('BAD_REQUEST:Client campaign requires a clientId.');
  }

  let clientName: string | null = null;
  let projectName: string | null = null;
  if (input.clientId) {
    const clients = await listClientsRepo();
    const cli = clients.find((c) => c.id === input.clientId);
    if (!cli) throw new Error('NOT_FOUND:Client not found.');
    clientName = cli.companyName;
  }
  if (input.projectId) {
    const bundle = await listProjectsBundleRepo();
    const prj = bundle.projects.find((p) => p.id === input.projectId);
    if (prj) projectName = prj.name;
  }

  const admin = getSupabaseAdminClient();
  if (admin) {
    const code = `CMP-${crypto.randomUUID().slice(0, 6).toUpperCase()}`;
    const { data, error } = await admin
      .from('marketing_campaigns')
      .insert({
        campaign_code: code,
        account_scope: input.accountScope,
        client_id: input.accountScope === 'Client' ? input.clientId! : null,
        client_name: clientName,
        project_id: input.projectId ?? null,
        project_name: projectName,
        campaign_name: input.campaignName.trim(),
        objective: input.objective.trim(),
        platforms: input.platforms.length > 0 ? input.platforms : ['Instagram'],
        start_date: input.startDate,
        end_date: input.endDate,
        budget_inr: Math.max(0, Math.round(Number(input.budgetInr || 0) * 100) / 100),
        status: 'Active',
        owner_id: actor.id,
        owner_name: actor.fullName,
      })
      .select()
      .single();
    if (error) throw mapSupabaseErr(error, 'Failed to create campaign.');
    return mapCampaignRow(data);
  }

  return withMarketingDevLock(() => {
    const db = readMarketingDb();
    const now = new Date().toISOString();
    const cmp: MarketingCampaignRecord = {
      id: `cmp-${crypto.randomUUID().slice(0, 8)}`,
      campaignCode: `CMP-${101 + db.campaigns.length}`,
      accountScope: input.accountScope,
      clientId: input.accountScope === 'Client' ? input.clientId! : null,
      clientName,
      projectId: input.projectId ?? null,
      projectName,
      campaignName: input.campaignName.trim(),
      objective: input.objective.trim(),
      platforms: input.platforms.length > 0 ? input.platforms : ['Instagram'],
      startDate: input.startDate,
      endDate: input.endDate,
      budgetInr: Math.max(0, Math.round(Number(input.budgetInr || 0) * 100) / 100),
      status: 'Active',
      ownerId: actor.id,
      ownerName: actor.fullName,
      createdAt: now,
      updatedAt: now,
    };
    db.campaigns.unshift(cmp);
    writeMarketingDb(db);
    return cmp;
  });
}

export async function updateCampaignStatusRepo(
  id: string,
  status: CampaignStatus
): Promise<MarketingCampaignRecord | null> {
  assertPersistenceReady();
  const admin = getSupabaseAdminClient();
  if (admin) {
    const { data, error } = await admin
      .from('marketing_campaigns')
      .update({ status, updated_at: new Date().toISOString() })
      .eq('id', id)
      .select()
      .maybeSingle();
    if (error) throw mapSupabaseErr(error, 'Failed to update campaign.');
    return data ? mapCampaignRow(data) : null;
  }

  return withMarketingDevLock(() => {
    const db = readMarketingDb();
    const cmp = db.campaigns.find((c) => c.id === id);
    if (!cmp) return null;
    cmp.status = status;
    cmp.updatedAt = new Date().toISOString();
    writeMarketingDb(db);
    return cmp;
  });
}

export async function listContentItemsRepo(
  actor?: EmployeeProfile,
  clientId?: string
): Promise<ContentItemRecord[]> {
  assertPersistenceReady();
  const admin = getSupabaseAdminClient();
  let rows: ContentItemRecord[];
  if (admin) {
    let q = admin.from('content_items').select('*').order('created_at', { ascending: false });
    if (clientId) q = q.eq('client_id', clientId);
    const { data, error } = await q;
    if (error) throw mapSupabaseErr(error, 'Failed to load content items.');
    rows = (data ?? []).map(mapContentRow);
  } else {
    rows = readMarketingDb().contentItems.filter((c) => !clientId || c.clientId === clientId);
  }

  if (actor && !isManagerOrAbove(actor.role)) {
    return rows.filter(
      (c) => c.accountScope === 'Aura Built' || c.assignedCreatorId === actor.id
    );
  }
  return rows;
}

export async function createContentItemRepo(
  actor: EmployeeProfile,
  input: {
    accountScope: AccountScope;
    clientId?: string | null;
    campaignId?: string | null;
    accountId?: string | null;
    title: string;
    contentType: ContentType;
    platform: SocialPlatform;
    caption?: string;
    hashtags?: string;
    mediaRef?: string;
    scheduledDate?: string | null;
    scheduledTime?: string | null;
    deadlineDate?: string | null;
    status?: ContentStatus;
  }
): Promise<ContentItemRecord> {
  assertPersistenceReady();
  if (!input.title.trim()) throw new Error('BAD_REQUEST:Content title is required.');
  if (input.accountScope === 'Client' && !input.clientId) {
    throw new Error('BAD_REQUEST:Client content must reference a clientId.');
  }

  let clientName: string | null = null;
  if (input.clientId) {
    const clients = await listClientsRepo();
    const cli = clients.find((c) => c.id === input.clientId);
    if (!cli) throw new Error('NOT_FOUND:Client not found.');
    clientName = cli.companyName;
  }

  const admin = getSupabaseAdminClient();
  if (admin) {
    const code = `CNT-${crypto.randomUUID().slice(0, 6).toUpperCase()}`;
    const { data, error } = await admin
      .from('content_items')
      .insert({
        content_code: code,
        account_scope: input.accountScope,
        client_id: input.accountScope === 'Client' ? input.clientId! : null,
        client_name: clientName,
        campaign_id: input.campaignId ?? null,
        account_id: input.accountId ?? null,
        title: input.title.trim(),
        content_type: input.contentType,
        platform: input.platform,
        caption: input.caption?.trim() || '',
        hashtags: input.hashtags?.trim() || '',
        media_ref: input.mediaRef?.trim() ?? null,
        scheduled_date: input.scheduledDate || null,
        scheduled_time: input.scheduledTime || null,
        deadline_date: input.deadlineDate || null,
        status: input.status || 'In Production',
        assigned_creator_id: actor.id,
        assigned_creator_name: actor.fullName,
      })
      .select()
      .single();
    if (error) throw mapSupabaseErr(error, 'Failed to create content item.');

    await admin.from('content_versions').insert({
      content_id: data.id,
      version_number: 1,
      caption: data.caption,
      hashtags: data.hashtags,
      content_type: data.content_type,
      media_ref: data.media_ref,
      change_summary: 'Initial draft created',
      created_by: actor.id,
      created_by_name: actor.fullName,
    });
    return mapContentRow(data);
  }

  return withMarketingDevLock(() => {
    const db = readMarketingDb();
    const now = new Date().toISOString();
    const item: ContentItemRecord = {
      id: `cnt-${crypto.randomUUID().slice(0, 8)}`,
      contentCode: `CNT-${101 + db.contentItems.length}`,
      accountScope: input.accountScope,
      clientId: input.accountScope === 'Client' ? input.clientId! : null,
      clientName,
      campaignId: input.campaignId ?? null,
      accountId: input.accountId ?? null,
      title: input.title.trim(),
      contentType: input.contentType,
      platform: input.platform,
      caption: input.caption?.trim() || '',
      hashtags: input.hashtags?.trim() || '',
      mediaRef: input.mediaRef?.trim(),
      scheduledDate: input.scheduledDate || null,
      scheduledTime: input.scheduledTime || null,
      deadlineDate: input.deadlineDate || null,
      status: input.status || 'In Production',
      assignedCreatorId: actor.id,
      assignedCreatorName: actor.fullName,
      reach: 0,
      impressions: 0,
      engagements: 0,
      createdAt: now,
      updatedAt: now,
    };
    db.contentItems.unshift(item);
    db.contentVersions.push({
      id: `cver-${crypto.randomUUID().slice(0, 8)}`,
      contentId: item.id,
      versionNumber: 1,
      caption: item.caption,
      hashtags: item.hashtags,
      contentType: item.contentType,
      mediaRef: item.mediaRef ?? null,
      changeSummary: 'Initial draft created',
      createdById: actor.id,
      createdByName: actor.fullName,
      createdAt: now,
    });
    writeMarketingDb(db);
    return item;
  });
}

function decisionFromStatus(status: ContentStatus): string | null {
  switch (status) {
    case 'Internal Review':
      return 'Submitted for Review';
    case 'Client Approval':
      return 'Client Approval Requested';
    case 'Approved':
      return 'Approved';
    case 'Revision Requested':
      return 'Revision Requested';
    case 'Scheduled':
      return 'Scheduled';
    case 'Published':
      return 'Manually Published';
    case 'Cancelled':
      return 'Cancelled';
    default:
      return null;
  }
}

export async function publishContentManualRepo(
  actor: EmployeeProfile,
  id: string,
  options?: {
    publishingMethod?: 'MANUAL' | 'PLATFORM_API';
    publishedUrl?: string;
    idempotencyKey?: string;
  }
): Promise<ContentItemRecord> {
  assertPersistenceReady();
  const method = options?.publishingMethod ?? 'MANUAL';
  if (method === 'PLATFORM_API') {
    throw new Error(
      'BAD_REQUEST:Platform API publishing is not configured; cannot claim platform delivery without a confirmed API response.'
    );
  }

  const key = options?.idempotencyKey?.trim() || `manual-${id}-${crypto.randomUUID().slice(0, 8)}`;
  const admin = getSupabaseAdminClient();
  if (admin) {
    const { data, error } = await admin.rpc('publish_content_manual_atomic', {
      p_content_id: id,
      p_actor_id: actor.id,
      p_actor_name: actor.fullName,
      p_published_url: options?.publishedUrl ?? null,
      p_idempotency_key: key,
    });
    if (error) throw mapSupabaseErr(error, 'Failed to manually publish content.');
    return mapContentRow(data);
  }

  return withMarketingDevLock(() => {
    const db = readMarketingDb();
    const item = db.contentItems.find((c) => c.id === id);
    if (!item) throw new Error('NOT_FOUND:Content item not found.');

    const now = new Date().toISOString();
    if (item.status === 'Published') {
      db.publishingAttempts.unshift({
        id: `pub-${crypto.randomUUID().slice(0, 8)}`,
        contentId: item.id,
        platform: item.platform,
        publishingMethod: 'MANUAL',
        attemptStatus: 'Rejected',
        attemptedById: actor.id,
        attemptedByName: actor.fullName,
        attemptedAt: now,
        errorMessage: 'Duplicate publishing attempt rejected (409).',
        idempotencyKey: key,
      });
      writeMarketingDb(db);
      throw new Error('CONFLICT:Content item is already published.');
    }

    if (item.status !== 'Approved' && item.status !== 'Scheduled') {
      throw new Error(
        'BAD_REQUEST:Content item must be Approved or Scheduled before manual publishing.'
      );
    }

    item.status = 'Published';
    if (!item.scheduledDate) item.scheduledDate = now.slice(0, 10);
    if (options?.publishedUrl !== undefined) item.publishedUrl = options.publishedUrl;
    item.updatedAt = now;

    db.publishingAttempts.unshift({
      id: `pub-${crypto.randomUUID().slice(0, 8)}`,
      contentId: item.id,
      platform: item.platform,
      publishingMethod: 'MANUAL',
      attemptStatus: 'Succeeded',
      attemptedById: actor.id,
      attemptedByName: actor.fullName,
      attemptedAt: now,
      completedAt: now,
      idempotencyKey: key,
    });

    db.approvalHistory.unshift({
      id: `capp-${crypto.randomUUID().slice(0, 8)}`,
      contentId: item.id,
      actorId: actor.id,
      actorName: actor.fullName,
      decision: 'Manually Published',
      notes: options?.publishedUrl || 'Marked as manually published',
      createdAt: now,
    });

    db.auditLogs.unshift({
      id: `maud-${crypto.randomUUID().slice(0, 8)}`,
      entityType: 'content_item',
      entityId: item.id,
      actorName: actor.fullName,
      action: 'MANUAL_PUBLISH',
      details: `${item.platform}: ${item.title}`,
      createdAt: now,
    });

    writeMarketingDb(db);
    return item;
  });
}

export async function updateContentItemRepo(
  actor: EmployeeProfile,
  id: string,
  patch: {
    status?: ContentStatus;
    approvalNotes?: string;
    scheduledDate?: string | null;
    scheduledTime?: string | null;
    caption?: string;
    hashtags?: string;
    mediaRef?: string;
    changeSummary?: string;
    publishedUrl?: string;
    publishingMethod?: 'MANUAL' | 'PLATFORM_API';
    idempotencyKey?: string;
  }
): Promise<ContentItemRecord | null> {
  assertPersistenceReady();

  if (patch.status === 'Published' || patch.publishingMethod === 'PLATFORM_API') {
    return publishContentManualRepo(actor, id, {
      publishingMethod: patch.publishingMethod ?? 'MANUAL',
      publishedUrl: patch.publishedUrl,
      idempotencyKey: patch.idempotencyKey,
    });
  }

  const admin = getSupabaseAdminClient();
  if (admin) {
    const { data: existing, error: fetchErr } = await admin
      .from('content_items')
      .select('*')
      .eq('id', id)
      .maybeSingle();
    if (fetchErr) throw mapSupabaseErr(fetchErr, 'Failed to load content item.');
    if (!existing) return null;

    if (!isManagerOrAbove(actor.role) && existing.assigned_creator_id !== actor.id) {
      throw new Error('FORBIDDEN:You can only edit content items assigned to you.');
    }

    const now = new Date().toISOString();
    const nextCaption = patch.caption !== undefined ? patch.caption : existing.caption;
    const nextHashtags = patch.hashtags !== undefined ? patch.hashtags : existing.hashtags;
    const nextMediaRef = patch.mediaRef !== undefined ? patch.mediaRef : existing.media_ref;

    const { data: updated, error: updErr } = await admin
      .from('content_items')
      .update({
        status: patch.status ?? existing.status,
        approval_notes: patch.approvalNotes !== undefined ? patch.approvalNotes : existing.approval_notes,
        scheduled_date: patch.scheduledDate !== undefined ? patch.scheduledDate : existing.scheduled_date,
        scheduled_time: patch.scheduledTime !== undefined ? patch.scheduledTime : existing.scheduled_time,
        caption: nextCaption,
        hashtags: nextHashtags,
        media_ref: nextMediaRef,
        published_url: patch.publishedUrl !== undefined ? patch.publishedUrl : existing.published_url,
        updated_at: now,
      })
      .eq('id', id)
      .select()
      .single();
    if (updErr) throw mapSupabaseErr(updErr, 'Failed to update content item.');

    if (
      (patch.caption !== undefined && patch.caption !== existing.caption) ||
      (patch.hashtags !== undefined && patch.hashtags !== existing.hashtags) ||
      (patch.mediaRef !== undefined && patch.mediaRef !== existing.media_ref)
    ) {
      const { data: maxVer } = await admin
        .from('content_versions')
        .select('version_number')
        .eq('content_id', id)
        .order('version_number', { ascending: false })
        .limit(1)
        .maybeSingle();
      const nextNum = (maxVer?.version_number ?? 0) + 1;
      await admin.from('content_versions').insert({
        content_id: id,
        version_number: nextNum,
        caption: nextCaption,
        hashtags: nextHashtags,
        content_type: updated.content_type,
        media_ref: nextMediaRef,
        change_summary: patch.changeSummary || 'Updated content copy/media',
        created_by: actor.id,
        created_by_name: actor.fullName,
      });
    }

    const decision = patch.status ? decisionFromStatus(patch.status) : null;
    if (decision) {
      await admin.from('content_approval_history').insert({
        content_id: id,
        actor_id: actor.id,
        actor_name: actor.fullName,
        decision,
        notes: patch.approvalNotes ?? null,
      });
    }

    return mapContentRow(updated);
  }

  return withMarketingDevLock(() => {
    const db = readMarketingDb();
    const item = db.contentItems.find((c) => c.id === id);
    if (!item) return null;

    if (!isManagerOrAbove(actor.role) && item.assignedCreatorId !== actor.id) {
      throw new Error('FORBIDDEN:You can only edit content items assigned to you.');
    }

    const contentChanged =
      (patch.caption !== undefined && patch.caption !== item.caption) ||
      (patch.hashtags !== undefined && patch.hashtags !== item.hashtags) ||
      (patch.mediaRef !== undefined && patch.mediaRef !== item.mediaRef);

    if (patch.status) item.status = patch.status;
    if (patch.approvalNotes !== undefined) item.approvalNotes = patch.approvalNotes;
    if (patch.scheduledDate !== undefined) item.scheduledDate = patch.scheduledDate;
    if (patch.scheduledTime !== undefined) item.scheduledTime = patch.scheduledTime;
    if (patch.caption !== undefined) item.caption = patch.caption;
    if (patch.hashtags !== undefined) item.hashtags = patch.hashtags;
    if (patch.mediaRef !== undefined) item.mediaRef = patch.mediaRef;
    if (patch.publishedUrl !== undefined) item.publishedUrl = patch.publishedUrl;

    const now = new Date().toISOString();
    item.updatedAt = now;

    if (contentChanged) {
      const existingVers = db.contentVersions.filter((v) => v.contentId === item.id);
      const maxVer = existingVers.reduce((m, v) => Math.max(m, v.versionNumber), 0);
      db.contentVersions.push({
        id: `cver-${crypto.randomUUID().slice(0, 8)}`,
        contentId: item.id,
        versionNumber: maxVer + 1,
        caption: item.caption,
        hashtags: item.hashtags,
        contentType: item.contentType,
        mediaRef: item.mediaRef ?? null,
        changeSummary: patch.changeSummary || 'Updated content copy/media',
        createdById: actor.id,
        createdByName: actor.fullName,
        createdAt: now,
      });
    }

    const decision = patch.status ? decisionFromStatus(patch.status) : null;
    if (decision) {
      db.approvalHistory.unshift({
        id: `capp-${crypto.randomUUID().slice(0, 8)}`,
        contentId: item.id,
        actorId: actor.id,
        actorName: actor.fullName,
        decision,
        notes: patch.approvalNotes ?? null,
        createdAt: now,
      });
    }

    db.auditLogs.unshift({
      id: `maud-${crypto.randomUUID().slice(0, 8)}`,
      entityType: 'content_item',
      entityId: item.id,
      actorName: actor.fullName,
      action: `CONTENT_${(patch.status || 'UPDATED').toUpperCase().replace(/\s+/g, '_')}`,
      details: patch.approvalNotes || item.title,
      createdAt: now,
    });
    writeMarketingDb(db);
    return item;
  });
}

export async function getContentHistoryRepo(contentId: string) {
  assertPersistenceReady();
  const admin = getSupabaseAdminClient();
  if (admin) {
    const [verRes, appRes, pubRes] = await Promise.all([
      admin
        .from('content_versions')
        .select('*')
        .eq('content_id', contentId)
        .order('version_number', { ascending: false }),
      admin
        .from('content_approval_history')
        .select('*')
        .eq('content_id', contentId)
        .order('created_at', { ascending: false }),
      admin
        .from('publishing_attempts')
        .select('*')
        .eq('content_id', contentId)
        .order('attempted_at', { ascending: false }),
    ]);
    if (verRes.error) throw mapSupabaseErr(verRes.error, 'Failed to load content versions.');
    if (appRes.error) throw mapSupabaseErr(appRes.error, 'Failed to load approval history.');
    if (pubRes.error) throw mapSupabaseErr(pubRes.error, 'Failed to load publishing attempts.');
    return {
      versions: (verRes.data ?? []).map(mapVersionRow),
      approvalHistory: (appRes.data ?? []).map(mapApprovalRow),
      publishingAttempts: (pubRes.data ?? []).map(mapAttemptRow),
    };
  }

  const db = readMarketingDb();
  return {
    versions: db.contentVersions
      .filter((v) => v.contentId === contentId)
      .sort((a, b) => b.versionNumber - a.versionNumber),
    approvalHistory: db.approvalHistory.filter((a) => a.contentId === contentId),
    publishingAttempts: db.publishingAttempts.filter((p) => p.contentId === contentId),
  };
}

export async function listShootsRepo(
  actor?: EmployeeProfile,
  clientId?: string
): Promise<ShootPlanRecord[]> {
  assertPersistenceReady();
  const admin = getSupabaseAdminClient();
  let rows: ShootPlanRecord[];
  if (admin) {
    let q = admin.from('shoot_plans').select('*').order('shoot_date', { ascending: true });
    if (clientId) q = q.eq('client_id', clientId);
    const { data, error } = await q;
    if (error) throw mapSupabaseErr(error, 'Failed to load shoots.');
    rows = (data ?? []).map(mapShootRow);
  } else {
    rows = readMarketingDb().shoots.filter((s) => !clientId || s.clientId === clientId);
  }

  if (actor && !isManagerOrAbove(actor.role)) {
    return rows.filter(
      (s) =>
        s.accountScope === 'Aura Built' ||
        s.leadId === actor.id ||
        s.crewNames.includes(actor.fullName)
    );
  }
  return rows;
}

export async function createShootRepo(
  actor: EmployeeProfile,
  input: {
    accountScope: AccountScope;
    clientId?: string | null;
    title: string;
    shootDate: string;
    startTime: string;
    endTime: string;
    location: string;
    equipmentNotes?: string;
    shotList?: string[];
  }
): Promise<ShootPlanRecord> {
  assertPersistenceReady();
  if (!input.title.trim() || !input.shootDate || !input.location.trim()) {
    throw new Error('BAD_REQUEST:Shoot title, date, and location are required.');
  }
  let clientName: string | null = null;
  if (input.clientId) {
    const clients = await listClientsRepo();
    const cli = clients.find((c) => c.id === input.clientId);
    if (!cli) throw new Error('NOT_FOUND:Client not found.');
    clientName = cli.companyName;
  }

  const admin = getSupabaseAdminClient();
  if (admin) {
    const code = `SHT-${crypto.randomUUID().slice(0, 6).toUpperCase()}`;
    const { data, error } = await admin
      .from('shoot_plans')
      .insert({
        shoot_code: code,
        account_scope: input.accountScope,
        client_id: input.accountScope === 'Client' ? input.clientId! : null,
        client_name: clientName,
        title: input.title.trim(),
        shoot_date: input.shootDate,
        start_time: input.startTime || '10:00',
        end_time: input.endTime || '14:00',
        location: input.location.trim(),
        lead_id: actor.id,
        lead_name: actor.fullName,
        crew_names: [actor.fullName],
        equipment_notes: input.equipmentNotes?.trim() || '',
        shot_list: input.shotList || [],
        status: 'Planned',
      })
      .select()
      .single();
    if (error) throw mapSupabaseErr(error, 'Failed to schedule shoot.');
    return mapShootRow(data);
  }

  return withMarketingDevLock(() => {
    const db = readMarketingDb();
    const now = new Date().toISOString();
    const shoot: ShootPlanRecord = {
      id: `sht-${crypto.randomUUID().slice(0, 8)}`,
      shootCode: `SHT-${101 + db.shoots.length}`,
      accountScope: input.accountScope,
      clientId: input.accountScope === 'Client' ? input.clientId! : null,
      clientName,
      title: input.title.trim(),
      shootDate: input.shootDate,
      startTime: input.startTime || '10:00',
      endTime: input.endTime || '14:00',
      location: input.location.trim(),
      leadId: actor.id,
      leadName: actor.fullName,
      crewNames: [actor.fullName],
      equipmentNotes: input.equipmentNotes?.trim() || '',
      shotList: input.shotList || [],
      status: 'Planned',
      createdAt: now,
      updatedAt: now,
    };
    db.shoots.unshift(shoot);
    writeMarketingDb(db);
    return shoot;
  });
}

export async function updateShootStatusRepo(
  id: string,
  status: ShootStatus
): Promise<ShootPlanRecord | null> {
  assertPersistenceReady();
  const admin = getSupabaseAdminClient();
  if (admin) {
    const { data, error } = await admin
      .from('shoot_plans')
      .update({ status, updated_at: new Date().toISOString() })
      .eq('id', id)
      .select()
      .maybeSingle();
    if (error) throw mapSupabaseErr(error, 'Failed to update shoot.');
    return data ? mapShootRow(data) : null;
  }

  return withMarketingDevLock(() => {
    const db = readMarketingDb();
    const shoot = db.shoots.find((s) => s.id === id);
    if (!shoot) return null;
    shoot.status = status;
    shoot.updatedAt = new Date().toISOString();
    writeMarketingDb(db);
    return shoot;
  });
}

export async function listIdeasRepo(actor?: EmployeeProfile): Promise<ContentIdeaRecord[]> {
  assertPersistenceReady();
  const admin = getSupabaseAdminClient();
  let rows: ContentIdeaRecord[];
  if (admin) {
    const { data, error } = await admin
      .from('content_ideas')
      .select('*')
      .order('created_at', { ascending: false });
    if (error) throw mapSupabaseErr(error, 'Failed to load ideas.');
    rows = (data ?? []).map(mapIdeaRow);
  } else {
    rows = readMarketingDb().ideas;
  }

  if (actor && !isManagerOrAbove(actor.role)) {
    return rows.filter((i) => i.accountScope === 'Aura Built' || i.createdById === actor.id);
  }
  return rows;
}

export async function createIdeaRepo(
  actor: EmployeeProfile,
  input: {
    accountScope: AccountScope;
    clientId?: string | null;
    title: string;
    hook?: string;
    format: ContentType;
    platform: SocialPlatform;
    tags?: string[];
  }
): Promise<ContentIdeaRecord> {
  assertPersistenceReady();
  if (!input.title.trim()) throw new Error('BAD_REQUEST:Idea title is required.');
  let clientName: string | null = null;
  if (input.clientId) {
    const clients = await listClientsRepo();
    const cli = clients.find((c) => c.id === input.clientId);
    if (cli) clientName = cli.companyName;
  }

  const admin = getSupabaseAdminClient();
  if (admin) {
    const { data, error } = await admin
      .from('content_ideas')
      .insert({
        account_scope: input.accountScope,
        client_id: input.accountScope === 'Client' ? input.clientId ?? null : null,
        client_name: clientName,
        title: input.title.trim(),
        hook: input.hook?.trim() || '',
        format: input.format,
        platform: input.platform,
        tags: input.tags || [],
        status: 'New',
        created_by_id: actor.id,
        created_by_name: actor.fullName,
      })
      .select()
      .single();
    if (error) throw mapSupabaseErr(error, 'Failed to create idea.');
    return mapIdeaRow(data);
  }

  return withMarketingDevLock(() => {
    const db = readMarketingDb();
    const idea: ContentIdeaRecord = {
      id: `idea-${crypto.randomUUID().slice(0, 8)}`,
      accountScope: input.accountScope,
      clientId: input.accountScope === 'Client' ? input.clientId ?? null : null,
      clientName,
      title: input.title.trim(),
      hook: input.hook?.trim() || '',
      format: input.format,
      platform: input.platform,
      tags: input.tags || [],
      status: 'New',
      createdById: actor.id,
      createdByName: actor.fullName,
      createdAt: new Date().toISOString(),
    };
    db.ideas.unshift(idea);
    writeMarketingDb(db);
    return idea;
  });
}

export async function convertIdeaToContentRepo(
  actor: EmployeeProfile,
  ideaId: string
): Promise<{ idea: ContentIdeaRecord; contentItem: ContentItemRecord }> {
  assertPersistenceReady();
  const admin = getSupabaseAdminClient();
  if (admin) {
    const { data: ideaRow, error: fetchErr } = await admin
      .from('content_ideas')
      .select('*')
      .eq('id', ideaId)
      .maybeSingle();
    if (fetchErr) throw mapSupabaseErr(fetchErr, 'Failed to load idea.');
    if (!ideaRow) throw new Error('NOT_FOUND:Content idea not found.');
    if (ideaRow.status === 'Converted') {
      throw new Error('CONFLICT:Idea has already been converted to content.');
    }

    const { data: updatedIdea, error: updErr } = await admin
      .from('content_ideas')
      .update({ status: 'Converted' })
      .eq('id', ideaId)
      .select()
      .single();
    if (updErr) throw mapSupabaseErr(updErr, 'Failed to update idea status.');

    const idea = mapIdeaRow(updatedIdea);
    const contentItem = await createContentItemRepo(actor, {
      accountScope: idea.accountScope,
      clientId: idea.clientId ?? null,
      title: idea.title,
      contentType: idea.format,
      platform: idea.platform,
      caption: idea.hook,
      hashtags: idea.tags.map((t) => `#${t.replace(/\s+/g, '')}`).join(' '),
      status: 'In Production',
    });
    return { idea, contentItem };
  }

  return withMarketingDevLock(() => {
    const db = readMarketingDb();
    const idea = db.ideas.find((i) => i.id === ideaId);
    if (!idea) throw new Error('NOT_FOUND:Content idea not found.');
    if (idea.status === 'Converted') {
      throw new Error('CONFLICT:Idea has already been converted to content.');
    }
    const now = new Date().toISOString();
    idea.status = 'Converted';
    const contentItem: ContentItemRecord = {
      id: `cnt-${crypto.randomUUID().slice(0, 8)}`,
      contentCode: `CNT-${101 + db.contentItems.length}`,
      accountScope: idea.accountScope,
      clientId: idea.clientId ?? null,
      clientName: idea.clientName ?? null,
      title: idea.title,
      contentType: idea.format,
      platform: idea.platform,
      caption: idea.hook,
      hashtags: idea.tags.map((t) => `#${t.replace(/\s+/g, '')}`).join(' '),
      status: 'In Production',
      assignedCreatorId: actor.id,
      assignedCreatorName: actor.fullName,
      reach: 0,
      impressions: 0,
      engagements: 0,
      createdAt: now,
      updatedAt: now,
    };
    db.contentItems.unshift(contentItem);
    db.contentVersions.push({
      id: `cver-${crypto.randomUUID().slice(0, 8)}`,
      contentId: contentItem.id,
      versionNumber: 1,
      caption: contentItem.caption,
      hashtags: contentItem.hashtags,
      contentType: contentItem.contentType,
      mediaRef: null,
      changeSummary: 'Converted from Idea Bank',
      createdById: actor.id,
      createdByName: actor.fullName,
      createdAt: now,
    });
    writeMarketingDb(db);
    return { idea, contentItem };
  });
}

export async function listAssetsRepo(
  actor?: EmployeeProfile,
  clientId?: string
): Promise<MarketingAssetRecord[]> {
  assertPersistenceReady();
  const admin = getSupabaseAdminClient();
  let rows: MarketingAssetRecord[];
  if (admin) {
    let q = admin.from('marketing_assets').select('*').order('created_at', { ascending: false });
    if (clientId) q = q.eq('client_id', clientId);
    const { data, error } = await q;
    if (error) throw mapSupabaseErr(error, 'Failed to load assets.');
    rows = (data ?? []).map(mapAssetRow);
  } else {
    rows = readMarketingDb().assets.filter((a) => !clientId || a.clientId === clientId);
  }

  if (actor && !isManagerOrAbove(actor.role)) {
    return rows.filter(
      (a) => a.accountScope === 'Aura Built' || a.uploadedByName === actor.fullName
    );
  }
  return rows;
}

export async function createAssetRepo(
  actor: EmployeeProfile,
  input: {
    accountScope: AccountScope;
    clientId?: string | null;
    assetName: string;
    assetType: MarketingAssetRecord['assetType'];
    fileRef: string;
    versionLabel?: string;
  }
): Promise<MarketingAssetRecord> {
  assertPersistenceReady();
  if (!input.assetName.trim() || !input.fileRef.trim()) {
    throw new Error('BAD_REQUEST:Asset name and file reference are required.');
  }
  let clientName: string | null = null;
  if (input.clientId) {
    const clients = await listClientsRepo();
    const cli = clients.find((c) => c.id === input.clientId);
    if (cli) clientName = cli.companyName;
  }

  const admin = getSupabaseAdminClient();
  if (admin) {
    const { data, error } = await admin
      .from('marketing_assets')
      .insert({
        account_scope: input.accountScope,
        client_id: input.accountScope === 'Client' ? input.clientId ?? null : null,
        client_name: clientName,
        asset_name: input.assetName.trim(),
        asset_type: input.assetType,
        file_ref: input.fileRef.trim(),
        version_label: input.versionLabel?.trim() || 'v1.0',
        uploaded_by_name: actor.fullName,
      })
      .select()
      .single();
    if (error) throw mapSupabaseErr(error, 'Failed to create asset.');
    return mapAssetRow(data);
  }

  return withMarketingDevLock(() => {
    const db = readMarketingDb();
    const asset: MarketingAssetRecord = {
      id: `ast-${crypto.randomUUID().slice(0, 8)}`,
      accountScope: input.accountScope,
      clientId: input.accountScope === 'Client' ? input.clientId ?? null : null,
      clientName,
      assetName: input.assetName.trim(),
      assetType: input.assetType,
      fileRef: input.fileRef.trim(),
      versionLabel: input.versionLabel?.trim() || 'v1.0',
      uploadedByName: actor.fullName,
      createdAt: new Date().toISOString(),
    };
    db.assets.unshift(asset);
    writeMarketingDb(db);
    return asset;
  });
}
