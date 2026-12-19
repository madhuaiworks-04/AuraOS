'use client';

import React from 'react';
import { TaskDirectoryView } from '@/components/operations/TaskDirectoryView';

export default function TeamTasksPage() {
  return (
    <TaskDirectoryView
      mode="team"
      title="Team Tasks"
      subtitle="Team-scoped task assignments, dependencies, and delivery progress."
    />
  );
}
