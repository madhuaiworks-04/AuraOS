'use client';

import React from 'react';
import { usePathname } from 'next/navigation';
import Link from 'next/link';
import { SIDEBAR_NAV_GROUPS } from '@/lib/navigation/sidebar-config';
import { PlannedModuleState } from '@/components/ui/PlannedModuleState';

export default function PlannedModuleCatchAllPage() {
  const pathname = usePathname();

  let matchedGroup = 'AuraOS';
  let matchedItem = null;

  for (const group of SIDEBAR_NAV_GROUPS) {
    const found = group.items.find((item) => item.href === pathname);
    if (found) {
      matchedGroup = group.label;
      matchedItem = found;
      break;
    }
  }

  if (!matchedItem) {
    return (
      <div className="mx-auto max-w-xl py-16 text-center">
        <h1 className="font-brand text-3xl text-[var(--text-primary)]">Page Not Found</h1>
        <p className="mt-2 text-sm text-[var(--text-muted)]">
          The requested AuraOS route ({pathname}) does not exist.
        </p>
        <Link
          href="/"
          className="mt-5 inline-flex rounded-lg px-4 py-2 text-xs font-medium text-white"
          style={{ backgroundColor: 'var(--accent-primary)' }}
        >
          Return to Admin Dashboard
        </Link>
      </div>
    );
  }

  return (
    <PlannedModuleState
      title={matchedItem.label}
      group={matchedGroup}
      description={`The ${matchedItem.label} module is part of the AuraOS ${matchedGroup.toLowerCase()} suite and is scheduled for rollout once its dedicated backend services are enabled.`}
      dependencies={[
        `${matchedItem.label} backend API & schema`,
        'Role-based access control policy',
        'Audit logging & notification hooks',
        'Live data synchronization',
      ]}
    />
  );
}
