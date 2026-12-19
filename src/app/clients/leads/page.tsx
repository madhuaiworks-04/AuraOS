'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowRightCircle, Plus, X } from 'lucide-react';
import { LeadActivityRecord, LeadRecord, LeadStatus, PriorityLevel } from '@/types/phase03';
import { DataTable, ColumnDef } from '@/components/ui/DataTable';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { DetailSlideOver, SlideOverDetailData } from '@/components/ui/DetailSlideOver';
import { AuthRequiredState } from '@/components/ui/AuthRequiredState';
import { useUser } from '@/lib/auth/UserContext';
import { isManagerOrAbove } from '@/lib/auth/rbac';
import { SemanticStatus } from '@/lib/theme/tokens';

function leadStatusSemantic(status: LeadStatus): SemanticStatus {
  if (status === 'Won') return 'success';
  if (status === 'Lost') return 'overdue';
  if (status === 'Proposal Sent' || status === 'Negotiation') return 'marketing';
  return 'info';
}

export default function LeadsPage() {
  const router = useRouter();
  const { user } = useUser();
  const canConvert = isManagerOrAbove(user.role);

  const [leads, setLeads] = useState<LeadRecord[]>([]);
  const [activities, setActivities] = useState<LeadActivityRecord[]>([]);
  const [authRequired, setAuthRequired] = useState(false);
  const [loading, setLoading] = useState(true);
  const [slideOver, setSlideOver] = useState<SlideOverDetailData | null>(null);
  const [errorMsg, setErrorMsg] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [contactName, setContactName] = useState('');
  const [businessName, setBusinessName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [serviceInterested, setServiceInterested] = useState('Digital & Brand');
  const [estimatedDealValue, setEstimatedDealValue] = useState(25000);
  const [priority, setPriority] = useState<PriorityLevel>('Medium');

  const loadLeads = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/leads', { cache: 'no-store' });
      if (res.status === 401) {
        setAuthRequired(true);
        return;
      }
      if (res.ok) {
        const data = (await res.json()) as {
          leads: LeadRecord[];
          activities: LeadActivityRecord[];
        };
        setLeads(data.leads);
        setActivities(data.activities);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadLeads();
  }, [loadLeads]);

  const handleCreateLead = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    const res = await fetch('/api/leads', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contactName,
        businessName,
        email,
        phone,
        serviceInterested,
        estimatedDealValue,
        priority,
      }),
    });
    if (!res.ok) {
      const d = (await res.json()) as { error?: string };
      setErrorMsg(d.error || 'Failed to create lead.');
      return;
    }
    setContactName('');
    setBusinessName('');
    setEmail('');
    setModalOpen(false);
    loadLeads();
  };

  const handleConvert = async (leadId: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setErrorMsg('');
    const res = await fetch(`/api/leads/${leadId}/convert`, { method: 'POST' });
    if (!res.ok) {
      const d = (await res.json()) as { error?: string };
      setErrorMsg(d.error || 'Conversion failed.');
      return;
    }
    const data = (await res.json()) as { client: { id: string } };
    await loadLeads();
    router.push(`/clients/${data.client.id}`);
  };

  if (authRequired) return <AuthRequiredState />;

  const wonCount = leads.filter((l) => l.status === 'Won').length;
  const conversionRate = leads.length ? Math.round((wonCount / leads.length) * 100) : 0;

  const columns: ColumnDef<LeadRecord>[] = [
    {
      key: 'business',
      header: 'Lead / Business',
      render: (r) => (
        <div>
          <p className="font-semibold text-[var(--text-primary)]">{r.businessName}</p>
          <p className="text-xs text-[var(--text-muted)]">
            {r.leadCode} · {r.contactName}
          </p>
        </div>
      ),
    },
    {
      key: 'service',
      header: 'Service',
      render: (r) => <span className="text-xs">{r.serviceInterested}</span>,
    },
    {
      key: 'value',
      header: 'Est. Value',
      render: (r) => (
        <span className="text-xs font-semibold">${r.estimatedDealValue.toLocaleString()}</span>
      ),
    },
    {
      key: 'assignee',
      header: 'Assigned To',
      render: (r) => (
        <span className="text-xs text-[var(--text-muted)]">
          {r.assignedEmployeeName || '—'}
        </span>
      ),
    },
    {
      key: 'status',
      header: 'Stage',
      render: (r) => <StatusBadge status={leadStatusSemantic(r.status)} label={r.status} />,
    },
    ...(canConvert
      ? [
          {
            key: 'convert',
            header: 'Convert',
            align: 'right' as const,
            render: (r: LeadRecord) =>
              !r.convertedClientId ? (
                <button
                  type="button"
                  onClick={(e) => handleConvert(r.id, e)}
                  className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-strong)] px-2.5 py-1 text-[11px] font-medium text-[var(--accent-highlight)] hover:bg-[var(--bg-hover)]"
                >
                  <ArrowRightCircle className="h-3.5 w-3.5" />
                  Convert
                </button>
              ) : (
                <span className="text-[11px] text-[var(--status-success)]">Converted</span>
              ),
          },
        ]
      : []),
  ];

  return (
    <div className="space-y-5 pb-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-brand text-3xl text-[var(--text-primary)]">Lead Management</h1>
          <p className="mt-1 text-sm text-[var(--text-muted)]">
            Track prospects, follow-ups, and lead-to-client conversions ({conversionRate}% conversion rate).
          </p>
        </div>
        <button
          type="button"
          onClick={() => setModalOpen(true)}
          className="inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-medium text-white"
          style={{ backgroundColor: 'var(--accent-primary)' }}
        >
          <Plus className="h-3.5 w-3.5" />
          Add Lead
        </button>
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

      {loading ? (
        <div className="h-48 rounded-2xl bg-[var(--border-subtle)] animate-pulse" />
      ) : (
        <DataTable
          data={leads}
          columns={columns}
          keyExtractor={(r) => r.id}
          onRowClick={(lead) =>
            setSlideOver({
              title: lead.businessName,
              subtitle: `${lead.leadCode} · ${lead.contactName}`,
              summary: lead.notes || `Interested in ${lead.serviceInterested}.`,
              badge: <StatusBadge status={leadStatusSemantic(lead.status)} label={lead.status} />,
              metadata: [
                { label: 'Email', value: lead.email },
                { label: 'Phone', value: lead.phone || '—' },
                { label: 'Est. Value', value: `$${lead.estimatedDealValue.toLocaleString()}` },
                { label: 'Next Follow-up', value: lead.nextFollowUpDate || '—' },
                { label: 'Assigned To', value: lead.assignedEmployeeName || '—' },
              ],
              recentActivity: activities
                .filter((a) => a.leadId === lead.id)
                .map((a) => `${a.activityType}: ${a.summary}`),
            })
          }
          emptyMessage="No leads recorded yet."
        />
      )}

      <DetailSlideOver
        open={Boolean(slideOver)}
        onClose={() => setSlideOver(null)}
        data={slideOver}
      />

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
              <h2 className="font-brand text-2xl text-[var(--text-primary)]">Add Lead</h2>
              <button type="button" onClick={() => setModalOpen(false)} className="p-1 text-[var(--text-muted)]">
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleCreateLead} className="mt-4 space-y-3">
              <input
                required
                placeholder="Business Name *"
                value={businessName}
                onChange={(e) => setBusinessName(e.target.value)}
                className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 py-2 text-sm text-[var(--text-primary)]"
              />
              <input
                required
                placeholder="Contact Name *"
                value={contactName}
                onChange={(e) => setContactName(e.target.value)}
                className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 py-2 text-sm text-[var(--text-primary)]"
              />
              <input
                required
                type="email"
                placeholder="Email *"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 py-2 text-sm text-[var(--text-primary)]"
              />
              <input
                placeholder="Phone"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 py-2 text-sm text-[var(--text-primary)]"
              />
              <input
                required
                placeholder="Service Interested In *"
                value={serviceInterested}
                onChange={(e) => setServiceInterested(e.target.value)}
                className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 py-2 text-sm text-[var(--text-primary)]"
              />
              <div className="grid grid-cols-2 gap-3">
                <input
                  type="number"
                  min={0}
                  value={estimatedDealValue}
                  onChange={(e) => setEstimatedDealValue(Number(e.target.value))}
                  className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 py-2 text-sm text-[var(--text-primary)]"
                />
                <select
                  value={priority}
                  onChange={(e) => setPriority(e.target.value as PriorityLevel)}
                  className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 py-2 text-sm text-[var(--text-primary)]"
                >
                  <option value="Low">Low</option>
                  <option value="Medium">Medium</option>
                  <option value="High">High</option>
                  <option value="Urgent">Urgent</option>
                </select>
              </div>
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
                  Save Lead
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
