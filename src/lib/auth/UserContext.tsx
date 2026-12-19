'use client';

import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { UserProfile, UserRole } from '@/types/aura';
import { invalidateFetchCache } from '@/lib/client/fetch-dedup';
import { hasPermission, ROLE_DEFINITIONS } from './rbac';

interface UserContextValue {
  user: UserProfile;
  isAuthenticatedSession: boolean;
  sessionLoading: boolean;
  updateRole: (role: UserRole) => void;
  updateWorkspace: (workspaceName: string) => void;
  refreshSession: () => Promise<void>;
  logout: () => Promise<void>;
}

const DEFAULT_USER: UserProfile = {
  id: 'emp-001',
  employeeId: 'emp-001',
  employeeCode: 'AURA-001',
  name: 'Workspace Administrator',
  email: 'admin@aurabuilt.local',
  role: 'super_admin',
  roleTitle: 'Super Admin',
  workspaceName: 'Aura Built — HQ',
  avatarInitials: 'WA',
  canViewConfidentialPayroll: true,
  permissions: ['*'],
};

function initialsFromName(name: string): string {
  const parts = name.trim().split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] ?? ''}${parts[parts.length - 1][0] ?? ''}`.toUpperCase();
}

const UserContext = createContext<UserContextValue | undefined>(undefined);

export function UserProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<UserProfile>(DEFAULT_USER);
  const [isAuthenticatedSession, setIsAuthenticatedSession] = useState(false);
  const [sessionLoading, setSessionLoading] = useState(true);

  const refreshSession = useCallback(async () => {
    try {
      const res = await fetch('/api/auth/me', { cache: 'no-store' });
      if (!res.ok) return;
      const data = (await res.json()) as {
        authenticated: boolean;
        user: {
          id: string;
          employeeId: string;
          employeeCode: string;
          name: string;
          email: string;
          role: UserRole;
          roleTitle: string;
          permissions: string[];
        } | null;
      };
      if (data.authenticated && data.user) {
        setIsAuthenticatedSession(true);
        setUser((prev) => {
          if (prev.id !== data.user!.id || prev.role !== data.user!.role) {
            invalidateFetchCache();
          }
          return {
            ...prev,
            id: data.user!.id,
            employeeId: data.user!.employeeId,
            employeeCode: data.user!.employeeCode,
            name: data.user!.name,
            email: data.user!.email,
            role: data.user!.role,
            roleTitle: data.user!.roleTitle,
            avatarInitials: initialsFromName(data.user!.name),
            canViewConfidentialPayroll: hasPermission(data.user!.role, 'payroll:view'),
            permissions: data.user!.permissions,
          };
        });
      } else {
        invalidateFetchCache();
        setIsAuthenticatedSession(false);
      }
    } catch {
      // Keep default preview profile if offline
    } finally {
      setSessionLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshSession();
  }, [refreshSession]);

  const updateRole = useCallback((role: UserRole) => {
    if (isAuthenticatedSession) return;
    const def = ROLE_DEFINITIONS[role];
    setUser((prev) => ({
      ...prev,
      role,
      roleTitle: def?.label ?? role,
      canViewConfidentialPayroll: hasPermission(role, 'payroll:view'),
      permissions: def?.permissions ?? [],
    }));
  }, [isAuthenticatedSession]);

  const updateWorkspace = useCallback((workspaceName: string) => {
    setUser((prev) => ({ ...prev, workspaceName }));
  }, []);

  const logout = useCallback(async () => {
    await fetch('/api/auth/logout', { method: 'POST' });
    invalidateFetchCache();
    setIsAuthenticatedSession(false);
    setUser(DEFAULT_USER);
  }, []);

  const value = useMemo(
    () => ({
      user,
      isAuthenticatedSession,
      sessionLoading,
      updateRole,
      updateWorkspace,
      refreshSession,
      logout,
    }),
    [user, isAuthenticatedSession, sessionLoading, updateRole, updateWorkspace, refreshSession, logout]
  );

  return (
    <UserContext.Provider value={value}>
      {children}
    </UserContext.Provider>
  );
}

export function useUser() {
  const ctx = useContext(UserContext);
  if (!ctx) {
    throw new Error('useUser must be used within a UserProvider');
  }
  return ctx;
}
