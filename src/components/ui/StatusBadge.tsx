import React from 'react';
import { SemanticStatus, STATUS_STYLES } from '@/lib/theme/tokens';

interface StatusBadgeProps {
  status: SemanticStatus;
  label?: string;
  size?: 'sm' | 'md';
}

export function StatusBadge({ status, label, size = 'sm' }: StatusBadgeProps) {
  const token = STATUS_STYLES[status];
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full font-medium tracking-tight border ${
        size === 'sm' ? 'px-2.5 py-0.5 text-xs' : 'px-3 py-1 text-xs'
      }`}
      style={{
        color: token.colorVar,
        backgroundColor: token.bgVar,
        borderColor: token.borderVar,
      }}
    >
      <span
        className="h-1.5 w-1.5 rounded-full shrink-0"
        style={{ backgroundColor: token.colorVar }}
        aria-hidden="true"
      />
      <span>{label ?? token.label}</span>
    </span>
  );
}

export function DevFixtureBadge() {
  return (
    <span
      className="inline-flex items-center rounded px-1.5 py-0.5 text-[10px] font-medium tracking-tight border"
      style={{
        color: 'var(--text-muted)',
        borderColor: 'var(--border-subtle)',
        backgroundColor: 'rgba(154, 166, 178, 0.08)',
      }}
      title="Sample workspace preview data — sign in or connect records for live data"
    >
      Sample Data
    </span>
  );
}
