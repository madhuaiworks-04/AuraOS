'use client';

import React, { useEffect, useState, useCallback } from 'react';
import { Settings, Loader2, Check } from 'lucide-react';
import { AuthRequiredState } from '@/components/ui/AuthRequiredState';
import { useUser } from '@/lib/auth/UserContext';
import type { NotificationPreferenceRecord } from '@/types/phase07';

export default function InboxSettingsPage() {
  const { isAuthenticatedSession } = useUser();
  const [prefs, setPrefs] = useState<NotificationPreferenceRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [saved, setSaved] = useState(false);

  const loadPrefs = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/notifications');
      if (res.ok) {
        const d = (await res.json()) as { preferences: NotificationPreferenceRecord };
        setPrefs(d.preferences);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (isAuthenticatedSession) void loadPrefs();
  }, [isAuthenticatedSession, loadPrefs]);

  async function savePrefs(patch: Partial<NotificationPreferenceRecord>) {
    setSaved(false);
    const res = await fetch('/api/notifications', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'update_preferences', ...patch }),
    });
    if (res.ok) {
      const d = (await res.json()) as { preferences: NotificationPreferenceRecord };
      setPrefs(d.preferences);
      setSaved(true);
    }
  }

  if (!isAuthenticatedSession) return <AuthRequiredState />;

  return (
    <div className="space-y-6 max-w-2xl">
      <div>
        <h1 className="text-2xl font-bold text-[#F4F6F8] flex items-center gap-2">
          <Settings className="w-6 h-6 text-[#F5822A]" />
          Inbox &amp; Notification Settings
        </h1>
        <p className="text-sm text-[#9AA6B2] mt-1">
          Configure in-app alerts and notification channel preferences.
        </p>
      </div>

      {loading || !prefs ? (
        <div className="rounded-xl border border-[#293442] bg-[#1D2733] p-8 text-center text-[#9AA6B2]">
          <Loader2 className="w-6 h-6 animate-spin mx-auto mb-2 text-[#F5822A]" />
          Loading preferences...
        </div>
      ) : (
        <div className="rounded-xl border border-[#293442] bg-[#1D2733] p-6 space-y-4">
          <label className="flex items-center justify-between cursor-pointer">
            <div>
              <p className="text-sm font-medium text-[#F4F6F8]">In-App Notifications</p>
              <p className="text-xs text-[#9AA6B2]">Receive real-time alerts from Phases 02–07.</p>
            </div>
            <input
              type="checkbox"
              checked={prefs.inAppEnabled}
              onChange={(e) => void savePrefs({ inAppEnabled: e.target.checked })}
            />
          </label>
          <label className="flex items-center justify-between cursor-pointer border-t border-[#293442] pt-4">
            <div>
              <p className="text-sm font-medium text-[#F4F6F8]">Email Digest</p>
              <p className="text-xs text-[#9AA6B2]">Summary digest (requires configured SMTP/Gmail provider).</p>
            </div>
            <input
              type="checkbox"
              checked={prefs.emailDigestEnabled}
              onChange={(e) => void savePrefs({ emailDigestEnabled: e.target.checked })}
            />
          </label>
          {saved && (
            <p className="text-xs text-emerald-400 flex items-center gap-1 pt-2">
              <Check className="w-3.5 h-3.5" /> Preferences saved.
            </p>
          )}
        </div>
      )}
    </div>
  );
}
