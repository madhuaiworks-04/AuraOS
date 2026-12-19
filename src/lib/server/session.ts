import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import { EmployeeProfile } from '@/types/aura';
import {
  isProductionEnv,
  SESSION_COOKIE_NAME,
  verifySessionToken,
} from './auth-crypto';
import { isSupabaseAdminConfigured, isSupabaseConfigured } from '@/lib/supabase/client';
import { getAuthActorByIdRepo } from './workforce-repo';

export async function getAuthenticatedEmployee(): Promise<EmployeeProfile | null> {
  if (isProductionEnv() && (!isSupabaseConfigured() || !isSupabaseAdminConfigured())) {
    return null;
  }

  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  const payload = verifySessionToken(token);
  if (!payload) return null;

  const emp = await getAuthActorByIdRepo(payload.employeeId);
  if (
    !emp ||
    emp.accountStatus !== 'Active' ||
    emp.employmentStatus === 'Archived'
  ) {
    return null;
  }
  return emp;
}

export function unauthorizedResponse(
  message = 'Authentication required. Please sign in.'
) {
  return NextResponse.json({ error: message }, { status: 401 });
}
