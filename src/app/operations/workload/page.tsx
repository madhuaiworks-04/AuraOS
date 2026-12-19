'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { AlertTriangle } from 'lucide-react';
import { EmployeeProfile } from '@/types/aura';
import { OpsTaskRecord } from '@/types/phase04';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { AuthRequiredState } from '@/components/ui/AuthRequiredState';

export default function WorkloadManagementPage() {
  const [employees, setEmployees] = useState<EmployeeProfile[]>([]);
  const [tasks, setTasks] = useState<OpsTaskRecord[]>([]);
  const [authRequired, setAuthRequired] = useState(false);

  const loadData = useCallback(async () => {
    const [eRes, tRes] = await Promise.all([
      fetch('/api/employees', { cache: 'no-store' }),
      fetch('/api/tasks', { cache: 'no-store' }),
    ]);
    if (eRes.status === 401) {
      setAuthRequired(true);
      return;
    }
    if (eRes.ok) setEmployees(((await eRes.json()) as { employees: EmployeeProfile[] }).employees);
    if (tRes.ok) setTasks(((await tRes.json()) as { tasks: OpsTaskRecord[] }).tasks);
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  if (authRequired) return <AuthRequiredState />;

  const today = new Date().toISOString().slice(0, 10);

  return (
    <div className="space-y-6 pb-8">
      <div>
        <h1 className="font-brand text-3xl text-[var(--text-primary)]">
          Workload Management
        </h1>
        <p className="mt-1 text-sm text-[var(--text-muted)]">
          Team capacity, estimated workload hours, and over-allocation alerts. Assignments require explicit manager approval.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
        {employees.map((emp) => {
          const empTasks = tasks.filter((t) => t.assigneeIds.includes(emp.id));
          const active = empTasks.filter((t) => t.status !== 'Completed' && t.status !== 'Cancelled');
          const completed = empTasks.filter((t) => t.status === 'Completed');
          const overdue = active.filter((t) => t.dueDate && t.dueDate < today);
          const estHours = active.reduce((sum, t) => sum + t.estimatedHours, 0);
          const weeklyCapacity = 40;
          const overAllocated = estHours > weeklyCapacity;

          return (
            <div
              key={emp.id}
              className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-5"
              style={{ boxShadow: 'var(--shadow-card)' }}
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h2 className="text-base font-semibold text-[var(--text-primary)]">{emp.fullName}</h2>
                  <p className="text-xs text-[var(--text-muted)]">
                    {emp.designation} · {emp.department}
                  </p>
                </div>
                {overAllocated ? (
                  <StatusBadge status="overdue" label="Over-Allocated" />
                ) : (
                  <StatusBadge status="success" label="Balanced" />
                )}
              </div>

              <div className="mt-4 grid grid-cols-2 gap-2.5 text-xs">
                <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card-subtle)] p-3">
                  <p className="text-[var(--text-muted)]">Active Tasks</p>
                  <p className="mt-1 text-lg font-bold text-[var(--text-primary)]">{active.length}</p>
                </div>
                <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card-subtle)] p-3">
                  <p className="text-[var(--text-muted)]">Overdue</p>
                  <p className="mt-1 text-lg font-bold text-[var(--status-overdue)]">{overdue.length}</p>
                </div>
                <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card-subtle)] p-3">
                  <p className="text-[var(--text-muted)]">Est. Hours</p>
                  <p className="mt-1 text-lg font-bold text-[var(--text-primary)]">{estHours}h / {weeklyCapacity}h</p>
                </div>
                <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card-subtle)] p-3">
                  <p className="text-[var(--text-muted)]">Completed</p>
                  <p className="mt-1 text-lg font-bold text-[var(--status-success)]">{completed.length}</p>
                </div>
              </div>

              {overAllocated && (
                <p className="mt-3 flex items-center gap-1.5 text-xs text-[var(--status-overdue)]">
                  <AlertTriangle className="h-3.5 w-3.5" />
                  Estimated hours exceed 40h weekly capacity. Consider rebalancing.
                </p>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
