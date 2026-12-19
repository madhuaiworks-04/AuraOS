'use client';

import React, { Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import { TaskDirectoryView } from '@/components/operations/TaskDirectoryView';

function AllTasksContent() {
  const searchParams = useSearchParams();
  const statusParam = searchParams.get('status');
  return (
    <TaskDirectoryView
      mode="all"
      title="All Tasks"
      subtitle="Organization-wide operational tasks linked to clients, projects, and dependencies."
      initialStatus={statusParam}
    />
  );
}

export default function TasksPage() {
  return (
    <Suspense fallback={<div className="p-6 text-xs text-[var(--text-muted)]">Loading tasks...</div>}>
      <AllTasksContent />
    </Suspense>
  );
}
