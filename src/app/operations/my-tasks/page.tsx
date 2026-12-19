'use client';

import React from 'react';
import { TaskDirectoryView } from '@/components/operations/TaskDirectoryView';

export default function MyTasksPage() {
  return (
    <TaskDirectoryView
      mode="my"
      title="My Tasks"
      subtitle="Your assigned tasks, upcoming deadlines, blockers, and submissions awaiting review."
    />
  );
}
