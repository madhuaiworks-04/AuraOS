'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { LeadRecord, LeadStatus } from '@/types/phase03';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { AuthRequiredState } from '@/components/ui/AuthRequiredState';

const PIPELINE_COLUMNS: LeadStatus[] = [
  'New',
  'Contacted',
  'Qualified',
  'Proposal Sent',
  'Negotiation',
  'Won',
  'Lost',
];

export default function CrmPipelinePage() {
  const [leads, setLeads] = useState<LeadRecord[]>([]);
  const [authRequired, setAuthRequired] = useState(false);
  const [draggedLeadId, setDraggedLeadId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState('');

  const loadLeads = useCallback(async () => {
    const res = await fetch('/api/leads', { cache: 'no-store' });
    if (res.status === 401) {
      setAuthRequired(true);
      return;
    }
    if (res.ok) {
      const data = (await res.json()) as { leads: LeadRecord[] };
      setLeads(data.leads);
    }
  }, []);

  useEffect(() => {
    loadLeads();
  }, [loadLeads]);

  const moveLead = async (leadId: string, nextStatus: LeadStatus) => {
    setErrorMsg('');
    const res = await fetch(`/api/leads/${leadId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: nextStatus }),
    });
    if (!res.ok) {
      const d = (await res.json()) as { error?: string };
      setErrorMsg(d.error || 'Stage transition rejected.');
      return;
    }
    loadLeads();
  };

  if (authRequired) return <AuthRequiredState />;

  return (
    <div className="space-y-5 pb-8">
      <div>
        <h1 className="font-brand text-3xl text-[var(--text-primary)]">CRM Pipeline</h1>
        <p className="mt-1 text-sm text-[var(--text-muted)]">
          Drag and drop lead cards across stages. Server validates allowed stage transitions.
        </p>
      </div>

      {errorMsg && (
        <div
          className="rounded-xl border px-4 py-3 text-xs"
          style={{
            borderColor: 'var(--status-overdue-border)',
            backgroundColor: 'var(--status-overdue-bg)',
            color: 'var(--status-overdue)',
          }}
        >
          {errorMsg}
        </div>
      )}

      <div className="flex gap-4 overflow-x-auto pb-4">
        {PIPELINE_COLUMNS.map((stage) => {
          const cards = leads.filter((l) => l.status === stage);
          return (
            <div
              key={stage}
              onDragOver={(e) => e.preventDefault()}
              onDrop={() => {
                if (draggedLeadId) {
                  moveLead(draggedLeadId, stage);
                  setDraggedLeadId(null);
                }
              }}
              className="flex w-72 shrink-0 flex-col rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-4"
            >
              <div className="flex items-center justify-between pb-3 border-b border-[var(--border-subtle)]">
                <span className="text-xs font-semibold uppercase tracking-wider text-[var(--text-primary)]">
                  {stage}
                </span>
                <span className="rounded-full bg-[var(--bg-card-subtle)] px-2 py-0.5 text-[11px] font-bold text-[var(--accent-highlight)]">
                  {cards.length}
                </span>
              </div>

              <div className="mt-3 space-y-3 min-h-[140px]">
                {cards.map((card) => (
                  <div
                    key={card.id}
                    draggable
                    onDragStart={() => setDraggedLeadId(card.id)}
                    className="cursor-grab rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card-subtle)] p-3.5 transition-all hover:border-[var(--accent-highlight)] active:cursor-grabbing"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <p className="text-sm font-semibold text-[var(--text-primary)]">
                        {card.businessName}
                      </p>
                      <StatusBadge
                        status={
                          card.priority === 'Urgent'
                            ? 'overdue'
                            : card.priority === 'High'
                            ? 'pending'
                            : 'info'
                        }
                        label={card.priority}
                      />
                    </div>
                    <p className="mt-1 text-xs text-[var(--text-muted)]">{card.contactName}</p>
                    <div className="mt-3 flex items-center justify-between text-xs">
                      <span className="font-bold text-[var(--accent-highlight)]">
                        ${card.estimatedDealValue.toLocaleString()}
                      </span>
                      <span className="text-[11px] text-[var(--text-muted)]">
                        {card.assignedEmployeeName || 'Unassigned'}
                      </span>
                    </div>
                    {card.nextFollowUpDate && (
                      <p className="mt-1.5 text-[11px] text-[var(--text-muted)]">
                        Follow-up: {card.nextFollowUpDate}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
