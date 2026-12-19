'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Calendar, Plus, X } from 'lucide-react';
import { ClientRecord, CrmProjectRecord, MeetingRecord, MeetingType } from '@/types/phase03';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { AuthRequiredState } from '@/components/ui/AuthRequiredState';

export default function MeetingsPage() {
  const [meetings, setMeetings] = useState<MeetingRecord[]>([]);
  const [clients, setClients] = useState<ClientRecord[]>([]);
  const [projects, setProjects] = useState<CrmProjectRecord[]>([]);
  const [authRequired, setAuthRequired] = useState(false);

  const [modalOpen, setModalOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [clientId, setClientId] = useState('');
  const [projectId, setProjectId] = useState('');
  const [meetingDate, setMeetingDate] = useState(new Date().toISOString().slice(0, 10));
  const [startTime, setStartTime] = useState('10:00');
  const [endTime, setEndTime] = useState('10:45');
  const [meetingType, setMeetingType] = useState<MeetingType>('Client Meeting');
  const [locationOrLink, setLocationOrLink] = useState('Video Conference');

  const loadData = useCallback(async () => {
    const [mRes, cRes, pRes] = await Promise.all([
      fetch('/api/meetings', { cache: 'no-store' }),
      fetch('/api/clients', { cache: 'no-store' }),
      fetch('/api/projects', { cache: 'no-store' }),
    ]);
    if (mRes.status === 401) {
      setAuthRequired(true);
      return;
    }
    if (mRes.ok) setMeetings(((await mRes.json()) as { meetings: MeetingRecord[] }).meetings);
    if (cRes.ok) setClients(((await cRes.json()) as { clients: ClientRecord[] }).clients);
    if (pRes.ok) setProjects(((await pRes.json()) as { projects: CrmProjectRecord[] }).projects);
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleSchedule = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch('/api/meetings', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title,
        clientId: clientId || null,
        projectId: projectId || null,
        meetingDate,
        startTime,
        endTime,
        meetingType,
        locationOrLink,
      }),
    });
    if (res.ok) {
      setTitle('');
      setModalOpen(false);
      loadData();
    }
  };

  const handleCancel = async (id: string) => {
    await fetch(`/api/meetings/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: 'Cancelled' }),
    });
    loadData();
  };

  if (authRequired) return <AuthRequiredState />;

  return (
    <div className="space-y-5 pb-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-brand text-3xl text-[var(--text-primary)]">Meetings</h1>
          <p className="mt-1 text-sm text-[var(--text-muted)]">
            Client, project review, strategy, and internal meetings linked to clients and projects.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setModalOpen(true)}
          className="inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-medium text-white"
          style={{ backgroundColor: 'var(--accent-primary)' }}
        >
          <Plus className="h-3.5 w-3.5" />
          Schedule Meeting
        </button>
      </div>

      <div className="space-y-3">
        {meetings.map((m) => (
          <div
            key={m.id}
            className="flex flex-col gap-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-5 sm:flex-row sm:items-center sm:justify-between"
          >
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-sm font-semibold text-[var(--text-primary)]">{m.title}</span>
                <StatusBadge
                  status={
                    m.status === 'Completed'
                      ? 'success'
                      : m.status === 'Cancelled'
                      ? 'overdue'
                      : 'info'
                  }
                  label={m.status}
                />
              </div>
              <p className="mt-1 text-xs text-[var(--text-muted)]">
                <Calendar className="mr-1 inline h-3.5 w-3.5" />
                {m.meetingDate} · {m.startTime}–{m.endTime} · {m.meetingType} ·{' '}
                {m.clientName || 'Internal'} {m.projectName ? `· ${m.projectName}` : ''}
              </p>
              {m.decisions && (
                <p className="mt-1 text-xs text-[var(--accent-highlight)]">
                  Decision: {m.decisions}
                </p>
              )}
            </div>
            {m.status === 'Scheduled' && (
              <button
                type="button"
                onClick={() => handleCancel(m.id)}
                className="self-start rounded-lg border border-[var(--border-subtle)] px-3 py-1.5 text-xs text-[var(--text-muted)] hover:text-[var(--status-overdue)]"
              >
                Cancel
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
              <h2 className="font-brand text-2xl text-[var(--text-primary)]">Schedule Meeting</h2>
              <button type="button" onClick={() => setModalOpen(false)} className="p-1 text-[var(--text-muted)]">
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleSchedule} className="mt-4 space-y-3">
              <input
                required
                placeholder="Meeting Title *"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 py-2 text-sm text-[var(--text-primary)]"
              />
              <select
                value={meetingType}
                onChange={(e) => setMeetingType(e.target.value as MeetingType)}
                className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 py-2 text-sm text-[var(--text-primary)]"
              >
                <option value="Client Meeting">Client Meeting</option>
                <option value="Project Review">Project Review</option>
                <option value="Sales Meeting">Sales Meeting</option>
                <option value="Strategy Meeting">Strategy Meeting</option>
                <option value="Internal Meeting">Internal Meeting</option>
              </select>
              <select
                value={clientId}
                onChange={(e) => setClientId(e.target.value)}
                className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 py-2 text-sm text-[var(--text-primary)]"
              >
                <option value="">No Linked Client</option>
                {clients.map((c) => (
                  <option key={c.id} value={c.id}>{c.companyName}</option>
                ))}
              </select>
              <select
                value={projectId}
                onChange={(e) => setProjectId(e.target.value)}
                className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 py-2 text-sm text-[var(--text-primary)]"
              >
                <option value="">No Linked Project</option>
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>{p.name}</option>
                ))}
              </select>
              <div className="grid grid-cols-3 gap-2">
                <input
                  type="date"
                  required
                  value={meetingDate}
                  onChange={(e) => setMeetingDate(e.target.value)}
                  className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-input)] px-2.5 py-2 text-xs text-[var(--text-primary)]"
                />
                <input
                  type="time"
                  required
                  value={startTime}
                  onChange={(e) => setStartTime(e.target.value)}
                  className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-input)] px-2.5 py-2 text-xs text-[var(--text-primary)]"
                />
                <input
                  type="time"
                  required
                  value={endTime}
                  onChange={(e) => setEndTime(e.target.value)}
                  className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-input)] px-2.5 py-2 text-xs text-[var(--text-primary)]"
                />
              </div>
              <input
                placeholder="Location or Meeting Link"
                value={locationOrLink}
                onChange={(e) => setLocationOrLink(e.target.value)}
                className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 py-2 text-sm text-[var(--text-primary)]"
              />
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="rounded-lg border border-[var(--border-subtle)] px-3.5 py-2 text-xs"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-lg px-4 py-2 text-xs font-medium text-white"
                  style={{ backgroundColor: 'var(--accent-primary)' }}
                >
                  Schedule
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
