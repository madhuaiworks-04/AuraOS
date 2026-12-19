import fs from 'node:fs';
import path from 'node:path';
import type { CostOptimizationRecommendation, FinancialAuditEvent } from '@/types/phase08';

export interface CostAllocationEntry {
  id: string;
  allocationDedupeKey: string;
  sourceType: 'employee_allocation' | 'freelancer' | 'marketing_production' | 'direct_expense';
  sourceRecordId: string;
  targetType: 'client' | 'project';
  targetId: string;
  amountInr: number;
  isEstimated: boolean;
  methodology: string;
  periodLabel: string;
  createdAt: string;
}

export interface Phase08DbState {
  costAllocations: CostAllocationEntry[];
  recommendations: CostOptimizationRecommendation[];
  auditEvents: FinancialAuditEvent[];
}

const DATA_DIR = path.join(process.cwd(), 'data');
const DB_FILE = path.join(DATA_DIR, 'auraos-phase08.json');

function assertDevStoreAllowed() {
  if (process.env.NODE_ENV === 'production') {
    throw new Error(
      'FORBIDDEN_DEV_STORE:Phase 08 JSON store is unconditionally disabled in production.'
    );
  }
}

export function readPhase08Db(): Phase08DbState {
  assertDevStoreAllowed();
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
  if (!fs.existsSync(DB_FILE)) {
    const initial: Phase08DbState = {
      costAllocations: [],
      recommendations: [],
      auditEvents: [],
    };
    fs.writeFileSync(DB_FILE, JSON.stringify(initial, null, 2), 'utf8');
    return initial;
  }
  return JSON.parse(fs.readFileSync(DB_FILE, 'utf8')) as Phase08DbState;
}

export function writePhase08Db(state: Phase08DbState): void {
  assertDevStoreAllowed();
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.writeFileSync(DB_FILE, JSON.stringify(state, null, 2), 'utf8');
}
