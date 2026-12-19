'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { MapPin, Plus, X } from 'lucide-react';
import { EmployeeProfile } from '@/types/aura';
import { ClientRecord, CrmProjectRecord } from '@/types/phase03';
import { SiteVisitRecord } from '@/types/phase04';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { AuthRequiredState } from '@/components/ui/AuthRequiredState';
import { useUser } from '@/lib/auth/UserContext';
import { isManagerOrAbove } from '@/lib/auth/rbac';

export default function SiteVisitsPage() {
  const { user } = useUser();
  const canManage = isManagerOrAbove(user.role);

  const [visits, setVisits] = useState<SiteVisitRecord[]>([]);
  const [clients, setClients] = useState<ClientRecord[]>([]);
  const [projects, setProjects] = useState<CrmProjectRecord[]>([]);
  const [employees, setEmployees] = useState<EmployeeProfile[]>([]);
  const [authRequired, setAuthRequired] = useState(false);

  const [modalOpen, setModalOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [location, setLocation] = useState('');
  const [visitDate, setVisitDate] = useState(new Date().toISOString().slice(0, 10));
  const [startTime, setStartTime] = useState('10:00');
  const [endTime, setEndTime] = useState('11:30');
  const [purpose, setPurpose] = useState('');
  const [clientId, setClientId] = useState('');
  const [projectId, setProjectId] = useState('');
  const [assignedEmployeeId, setAssignedEmployeeId] = useState('');

  const loadData = useCallback(async () => {
    const [svRes, cRes, pRes, eRes] = await Promise.all([
      fetch('/api/site-visits', { cache: 'no-store' }),
      fetch('/api/clients', { cache: 'no-store' }),
      fetch('/api/projects', { cache: 'no-store' }),
      fetch('/api/employees', { cache: 'no-store' }),
    ]);
    if (svRes.status === 401) {
      setAuthRequired(true);
      return;
    }
    if (svRes.ok) setVisits(((await svRes.json()) as { siteVisits: SiteVisitRecord[] }).siteVisits);
    if (cRes.ok) setClients(((await cRes.json()) as { clients: ClientRecord[] }).clients);
    if (pRes.ok) setProjects(((await pRes.json()) as { projects: CrmProjectRecord[] }).projects);
    if (eRes.ok) setEmployees(((await eRes.json()) as { employees: EmployeeProfile[] }).employees);
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleSchedule = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch('/api/site-visits', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title,
        location,
        visitDate,
        startTime,
        endTime,
        purpose,
        clientId: clientId || null,
        projectId: projectId || null,
        assignedEmployeeId: assignedEmployeeId || null,
      }),
    });
    if (res.ok) {
      setTitle('');
      setLocation('');
      setPurpose('');
      setModalOpen(false);
      loadData();
    }
  };

  const handleStatusChange = async (id: string, status: SiteVisitRecord['status']) => {
    await fetch(`/api/site-visits/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status }),
    });
    loadData();
  };

  if (authRequired) return <AuthRequiredState />;

  return (
    <div className="space-y-5 pb-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-brand text-3xl text-[var(--text-primary)]">Site Visits</h1>
          <p className="mt-1 text-sm text-[var(--text-muted)]">
            On-site client meetings, shoots, inspections, and visit reports.
          </p>
        </div>
        {canManage && (
          <button
            type="button"
            onClick={() => setModalOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-medium text-white"
            style={{ backgroundColor: 'var(--accent-primary)' }}
          >
            <Plus className="h-3.5 w-3.5" />
            Schedule Site Visit
          </button>
        )}
      </div>

      <div className="space-y-3">
        {visits.map((sv) => (
          <div key={sv.id} className="flex flex-col gap-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-5 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-bold text-[var(--accent-highlight)]">{sv.visitCode}</span>
                <span className="text-sm font-semibold text-[var(--text-primary)]">{sv.title}</span>
                <StatusBadge
                  status={
                    sv.status === 'Completed'
                      ? 'success'
                      : sv.status === 'Cancelled'
                      ? 'overdue'
                      : 'pending'
                  }
                  label={sv.status}
                />
              </div>
              <p className="mt-1 text-xs text-[var(--text-muted)]">
                <MapPin className="mr-1 inline h-3.5 w-3.5" />
                {sv.location} · {sv.visitDate} ({sv.startTime}–{sv.endTime}) · {sv.assignedEmployeeName || 'Unassigned'}
              </p>
              <p className="mt-1 text-xs text-[var(--text-secondary)]">Purpose: {sv.purpose}</p>
            </div>

            {sv.status !== 'Completed' && sv.status !== 'Cancelled' && (
              <button
                type="button"
                onClick={() => handleStatusChange(sv.id, 'Completed')}
                className="self-start rounded-lg px-3 py-1.5 text-xs font-medium text-white"
                style={{ backgroundColor: 'var(--status-success)' }}
              >
                Mark Completed
              </button>
            )}
          </div>
        ))}
      </div>

      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 px-4"
          onClick={() => setModalOpen(false)}
          role="dialog"
          aria-modal="true"
        >
          <div
            className="w-full max-w-md rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h2 className="font-brand text-2xl text-[var(--text-primary)]">Schedule Site Visit</h2>
              <button type="button" onClick={() => setModalOpen(false)} className="p-1 text-[var(--text-muted)]">
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleSchedule} className="mt-4 space-y-3">
              <input
                required
                placeholder="Visit Title *"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 py-2 text-sm text-[var(--text-primary)]"
              />
              <input
                required
                placeholder="Location *"
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 py-2 text-sm text-[var(--text-primary)]"
              />
              <input
                required
                placeholder="Purpose *"
                value={purpose}
                onChange={(e) => setPurpose(e.target.value)}
                className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 py-2 text-sm text-[var(--text-primary)]"
              />
              <div className="grid grid-cols-3 gap-2">
                <input type="date" required value={visitDate} onChange={(e) => setVisitDate(e.target.value)} className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-input)] px-2.5 py-2 text-xs text-[var(--text-primary)]" />
                <input type="time" required value={startTime} onChange={(e) => setStartTime(e.target.value)} className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-input)] px-2.5 py-2 text-xs text-[var(--text-primary)]" />
                <input type="time" required value={endTime} onChange={(e) => setEndTime(e.target.value)} className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-input)] px-2.5 py-2 text-xs text-[var(--text-primary)]" />
              </div>
              <select value={clientId} onChange={(e) => setClientId(e.target.value)} className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 py-2 text-xs text-[var(--text-primary)]">
                <option value="">No Linked Client</option>
                {clients.map((c) => <option key={c.id} value={c.id}>{c.companyName}</option>)}
              </select>
              <select value={projectId} onChange={(e) => setProjectId(e.target.value)} className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 py-2 text-xs text-[var(--text-primary)]">
                <option value="">No Linked Project</option>
                {projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
              </select>
              <select value={assignedEmployeeId} onChange={(e) => setAssignedEmployeeId(e.target.value)} className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 py-2 text-xs text-[var(--text-primary)]">
                <option value="">Assign Employee</option>
                {employees.map((emp) => <option key={emp.id} value={emp.id}>{emp.fullName}</option>)}
              </select>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setModalOpen(false)} className="rounded-lg border border-[var(--border-subtle)] px-3.5 py-2 text-xs">Cancel</button>
                <button type="submit" className="rounded-lg px-4 py-2 text-xs font-medium text-white" style={{ backgroundColor: 'var(--accent-primary)' }}>Schedule</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
