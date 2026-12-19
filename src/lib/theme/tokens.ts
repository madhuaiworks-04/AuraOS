export const AURA_COLORS = {
  vampireBlack: '#171717',
  gunmetal: '#41464B',
  walnutBrown: '#5C4033',
  khakiBrown: '#8B7355',
  whiteCoffee: '#F1E7D8',
  champagneGold: '#C6A66B',
  white: '#FFFFFF',
} as const;

export type SemanticStatus =
  | 'success'
  | 'pending'
  | 'overdue'
  | 'info'
  | 'marketing'
  | 'finance';

export const STATUS_STYLES: Record<
  SemanticStatus,
  {
    label: string;
    colorVar: string;
    bgVar: string;
    borderVar: string;
  }
> = {
  success: {
    label: 'Success',
    colorVar: 'var(--status-success)',
    bgVar: 'var(--status-success-bg)',
    borderVar: 'var(--status-success-border)',
  },
  pending: {
    label: 'Pending',
    colorVar: 'var(--status-pending)',
    bgVar: 'var(--status-pending-bg)',
    borderVar: 'var(--status-pending-border)',
  },
  overdue: {
    label: 'Overdue',
    colorVar: 'var(--status-overdue)',
    bgVar: 'var(--status-overdue-bg)',
    borderVar: 'var(--status-overdue-border)',
  },
  info: {
    label: 'Information',
    colorVar: 'var(--status-info)',
    bgVar: 'var(--status-info-bg)',
    borderVar: 'var(--status-info-border)',
  },
  marketing: {
    label: 'Marketing',
    colorVar: 'var(--status-marketing)',
    bgVar: 'var(--status-marketing-bg)',
    borderVar: 'var(--status-marketing-border)',
  },
  finance: {
    label: 'Finance',
    colorVar: 'var(--status-finance)',
    bgVar: 'var(--status-finance-bg)',
    borderVar: 'var(--status-finance-border)',
  },
};

export function toSemanticStatus(status: string): SemanticStatus {
  const s = status.toLowerCase();
  if (s === 'paid' || s === 'approved' || s === 'settled' || s === 'completed') return 'success';
  if (s === 'rejected' || s === 'cancelled' || s === 'overdue') return 'overdue';
  if (s === 'calculated' || s === 'partially paid') return 'finance';
  if (s === 'pending' || s === 'pending approval' || s === 'unpaid' || s === 'draft') return 'pending';
  return 'info';
}
