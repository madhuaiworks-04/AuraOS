'use client';

import React, { useEffect, useState, useCallback } from 'react';
import { Camera, Plus, Loader2, X, MapPin } from 'lucide-react';
import { AuthRequiredState } from '@/components/ui/AuthRequiredState';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { toSemanticStatus } from '@/lib/theme/tokens';
import { useUser } from '@/lib/auth/UserContext';
import { isManagerOrAbove } from '@/lib/auth/rbac';
import type { AccountScope, ShootPlanRecord, ShootStatus } from '@/types/phase06';

export default function ShootPlannerPage() {
  const { user, isAuthenticatedSession } = useUser();
  const [shoots, setShoots] = useState<ShootPlanRecord[]>([]);
  const [clients, setClients] = useState<{ id: string; companyName: string }[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showModal, setShowModal] = useState(false);

  const [accountScope, setAccountScope] = useState<AccountScope>('Client');
  const [clientId, setClientId] = useState('');
  const [title, setTitle] = useState('');
  const [shootDate, setShootDate] = useState('2026-12-23');
  const [location, setLocation] = useState('');
  const [equipmentNotes, setEquipmentNotes] = useState('');

  const canManage = isManagerOrAbove(user.role);

  const loadShoots = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [sRes, cliRes] = await Promise.all([fetch('/api/marketing/shoots'), fetch('/api/clients')]);
      if (!sRes.ok) throw new Error('Failed to load shoots.');
      const d = (await sRes.json()) as { shoots: ShootPlanRecord[] };
      setShoots(d.shoots);
      if (cliRes.ok) {
        const cliData = (await cliRes.json()) as { clients: { id: string; companyName: string }[] };
        setClients(cliData.clients);
        if (cliData.clients.length > 0 && !clientId) setClientId(cliData.clients[0].id);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to load shoots.');
    } finally {
      setLoading(false);
    }
  }, [clientId]);

  useEffect(() => {
    if (isAuthenticatedSession) void loadShoots();
  }, [isAuthenticatedSession, loadShoots]);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    try {
      const res = await fetch('/api/marketing/shoots', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          accountScope,
          clientId: accountScope === 'Client' ? clientId : null,
          title,
          shootDate,
          location,
          equipmentNotes,
        }),
      });
      const d = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(d.error || 'Failed to schedule shoot.');
      setShowModal(false);
      setTitle('');
      setLocation('');
      setEquipmentNotes('');
      await loadShoots();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to schedule shoot.');
    }
  }

  async function updateStatus(id: string, status: ShootStatus) {
    setError(null);
    try {
      const res = await fetch('/api/marketing/shoots', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id, status }),
      });
      if (!res.ok) throw new Error('Failed to update shoot status.');
      await loadShoots();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to update shoot.');
    }
  }

  if (!isAuthenticatedSession) return <AuthRequiredState />;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#F4F6F8] flex items-center gap-2">
            <Camera className="w-6 h-6 text-[#F5822A]" />
            Shoot Planner
          </h1>
          <p className="text-sm text-[#9AA6B2] mt-1">
            Schedule production shoots, locations, crew, and equipment checklists.
          </p>
        </div>
        {canManage && (
          <button
            onClick={() => setShowModal(true)}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#F5822A] hover:bg-[#E8731B] text-white text-sm font-medium"
          >
            <Plus className="w-4 h-4" />
            Schedule Shoot
          </button>
        )}
      </div>

      {error && (
        <div className="rounded-lg border border-red-500/30 bg-red-500/10 p-3 text-sm text-red-400">
          {error}
        </div>
      )}

      {loading ? (
        <div className="rounded-xl border border-[#293442] bg-[#1D2733] p-8 text-center text-[#9AA6B2]">
          <Loader2 className="w-6 h-6 animate-spin mx-auto mb-2 text-[#F5822A]" />
          Loading shoot plans...
        </div>
      ) : (
        <div className="space-y-4">
          {shoots.map((s) => (
            <div key={s.id} className="rounded-xl border border-[#293442] bg-[#1D2733] p-5 space-y-2">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <span className="text-xs font-mono text-[#F5822A]">
                    {s.shootCode} · {s.accountScope === 'Client' ? s.clientName : 'Aura Built'}
                  </span>
                  <h3 className="text-lg font-semibold text-[#F4F6F8]">{s.title}</h3>
                  <p className="text-xs text-[#9AA6B2] flex items-center gap-1.5 mt-1">
                    <MapPin className="w-3.5 h-3.5 text-[#F5822A]" />
                    {s.location} · {s.shootDate} ({s.startTime}–{s.endTime})
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <StatusBadge status={toSemanticStatus(s.status)} label={s.status} />
                  {canManage && s.status !== 'Completed' && (
                    <button
                      onClick={() => void updateStatus(s.id, 'Completed')}
                      className="px-2.5 py-1 rounded border border-[#293442] text-xs text-emerald-400 hover:bg-[#253140]"
                    >
                      Mark Completed
                    </button>
                  )}
                </div>
              </div>
              {s.equipmentNotes && (
                <p className="text-xs text-[#9AA6B2] bg-[#141B24] rounded-lg p-2.5">
                  Equipment: {s.equipmentNotes}
                </p>
              )}
            </div>
          ))}
        </div>
      )}

      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <form
            onSubmit={handleCreate}
            className="w-full max-w-md rounded-xl border border-[#293442] bg-[#1D2733] p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-semibold text-[#F4F6F8]">Schedule Shoot</h3>
              <button type="button" onClick={() => setShowModal(false)} className="text-[#9AA6B2]">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-[#9AA6B2] mb-1">Scope</label>
                <select
                  value={accountScope}
                  onChange={(e) => setAccountScope(e.target.value as AccountScope)}
                  className="w-full rounded-lg border border-[#293442] bg-[#0B0F14] px-3 py-2 text-sm text-[#F4F6F8]"
                >
                  <option value="Client">Client</option>
                  <option value="Aura Built">Aura Built</option>
                </select>
              </div>
              {accountScope === 'Client' && (
                <div>
                  <label className="block text-xs text-[#9AA6B2] mb-1">Client</label>
                  <select
                    value={clientId}
                    onChange={(e) => setClientId(e.target.value)}
                    className="w-full rounded-lg border border-[#293442] bg-[#0B0F14] px-3 py-2 text-sm text-[#F4F6F8]"
                  >
                    {clients.map((c) => (
                      <option key={c.id} value={c.id}>{c.companyName}</option>
                    ))}
                  </select>
                </div>
              )}
            </div>
            <div>
              <label className="block text-xs text-[#9AA6B2] mb-1">Shoot Title</label>
              <input
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="w-full rounded-lg border border-[#293442] bg-[#0B0F14] px-3 py-2 text-sm text-[#F4F6F8]"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-[#9AA6B2] mb-1">Date</label>
                <input
                  type="date"
                  required
                  value={shootDate}
                  onChange={(e) => setShootDate(e.target.value)}
                  className="w-full rounded-lg border border-[#293442] bg-[#0B0F14] px-3 py-2 text-sm text-[#F4F6F8]"
                />
              </div>
              <div>
                <label className="block text-xs text-[#9AA6B2] mb-1">Location</label>
                <input
                  required
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                  className="w-full rounded-lg border border-[#293442] bg-[#0B0F14] px-3 py-2 text-sm text-[#F4F6F8]"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs text-[#9AA6B2] mb-1">Equipment Notes</label>
              <input
                value={equipmentNotes}
                onChange={(e) => setEquipmentNotes(e.target.value)}
                className="w-full rounded-lg border border-[#293442] bg-[#0B0F14] px-3 py-2 text-sm text-[#F4F6F8]"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setShowModal(false)} className="px-4 py-2 rounded-lg border border-[#293442] text-sm text-[#9AA6B2]">
                Cancel
              </button>
              <button type="submit" className="px-4 py-2 rounded-lg bg-[#F5822A] text-sm font-medium text-white">
                Schedule
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
