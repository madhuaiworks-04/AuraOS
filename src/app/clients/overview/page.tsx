'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowUpRight } from 'lucide-react';
import { ClientApprovalRecord, ClientRecord, CrmProjectRecord, LeadRecord } from '@/types/phase03';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { AuthRequiredState } from '@/components/ui/AuthRequiredState';

export default function ClientOverviewPage() {
  const [clients, setClients] = useState<ClientRecord[]>([]);
  const [leads, setLeads] = useState<LeadRecord[]>([]);
  const [projects, setProjects] = useState<CrmProjectRecord[]>([]);
  const [approvals, setApprovals] = useState<ClientApprovalRecord[]>([]);
  const [authRequired, setAuthRequired] = useState(false);
  const [loading, setLoading] = useState(true);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [cRes, lRes, pRes, aRes] = await Promise.all([
        fetch('/api/clients', { cache: 'no-store' }),
        fetch('/api/leads', { cache: 'no-store' }),
        fetch('/api/projects', { cache: 'no-store' }),
        fetch('/api/approvals', { cache: 'no-store' }),
      ]);
      if (cRes.status === 401) {
        setAuthRequired(true);
        return;
      }
      if (cRes.ok) setClients(((await cRes.json()) as { clients: ClientRecord[] }).clients);
      if (lRes.ok) setLeads(((await lRes.json()) as { leads: LeadRecord[] }).leads);
      if (pRes.ok) setProjects(((await pRes.json()) as { projects: CrmProjectRecord[] }).projects);
      if (aRes.ok) setApprovals(((await aRes.json()) as { approvals: ClientApprovalRecord[] }).approvals);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  if (authRequired) return <AuthRequiredState />;
  if (loading) return <div className="h-64 rounded-2xl bg-[var(--border-subtle)] animate-pulse" />;

  const kpis = [
    { label: 'Total Clients', value: clients.filter((c) => c.status !== 'Archived').length, href: '/clients/crm' },
    { label: 'Active Clients', value: clients.filter((c) => c.status === 'Active').length, href: '/clients/crm?status=Active' },
    { label: 'Potential Clients', value: clients.filter((c) => c.status === 'Potential').length, href: '/clients/crm?status=Potential' },
    { label: 'Active Leads', value: leads.filter((l) => l.status !== 'Won' && l.status !== 'Lost').length, href: '/clients/leads' },
    { label: 'Projects in Progress', value: projects.filter((p) => p.status === 'In Progress').length, href: '/projects?status=In%20Progress' },
    { label: 'Pending Approvals', value: approvals.filter((a) => a.status === 'Pending').length, href: '/clients/approvals' },
    { label: 'Outstanding Payments', value: '—', href: '/clients/payments' },
    { label: 'Recently Added', value: clients.slice(0, 5).length, href: '/clients/crm' },
  ];

  return (
    <div className="space-y-6 pb-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-brand text-3xl text-[var(--text-primary)]">Client Overview</h1>
          <p className="mt-1 text-sm text-[var(--text-muted)]">
            CRM health, active client accounts, pipeline leads, and pending approvals.
          </p>
        </div>
        <div className="flex gap-2">
          <Link
            href="/clients/leads"
            className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3.5 py-2 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
          >
            Manage Leads
          </Link>
          <Link
            href="/clients/pipeline"
            className="rounded-xl px-4 py-2 text-xs font-medium text-white"
            style={{ backgroundColor: 'var(--accent-primary)' }}
          >
            Open CRM Pipeline
          </Link>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
        {kpis.map((k) => (
          <Link
            key={k.label}
            href={k.href}
            className="group rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-5 transition-colors hover:border-[var(--accent-highlight)]"
            style={{ boxShadow: 'var(--shadow-card)' }}
          >
            <div className="flex items-center justify-between">
              <p className="text-xs text-[var(--text-muted)]">{k.label}</p>
              <ArrowUpRight className="h-4 w-4 text-[var(--text-muted)] group-hover:text-[var(--accent-highlight)]" />
            </div>
            <p className="mt-3 text-2xl font-bold text-[var(--text-primary)]">{k.value}</p>
          </Link>
        ))}
      </div>

      <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-6">
        <div className="flex items-center justify-between">
          <h2 className="font-brand text-xl text-[var(--text-primary)]">Recently Added Clients</h2>
          <Link href="/clients/crm" className="text-xs font-medium text-[var(--accent-highlight)] hover:underline">
            View All Clients
          </Link>
        </div>
        <div className="mt-4 divide-y divide-[var(--border-subtle)]">
          {clients.slice(0, 5).map((cl) => (
            <Link
              key={cl.id}
              href={`/clients/${cl.id}`}
              className="flex items-center justify-between py-3 hover:bg-[var(--bg-hover)] px-2 rounded-lg transition-colors"
            >
              <div>
                <p className="text-sm font-semibold text-[var(--text-primary)]">
                  {cl.companyName}
                </p>
                <p className="text-xs text-[var(--text-muted)]">
                  {cl.clientCode} · {cl.contactPerson} · {cl.businessCategory}
                </p>
              </div>
              <StatusBadge
                status={cl.status === 'Active' ? 'success' : cl.status === 'Potential' ? 'info' : 'pending'}
                label={cl.status}
              />
            </Link>
          ))}
        </div>
      </section>
    </div>
  );
}
