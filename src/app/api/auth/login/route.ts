import { NextRequest, NextResponse } from 'next/server';
import {
  getSessionCookieOptions,
  isProductionEnv,
  SESSION_COOKIE_NAME,
  signSessionToken,
  verifyPassword,
} from '@/lib/server/auth-crypto';
import { readWorkforceDb } from '@/lib/server/workforce-store';
import {
  getSupabaseClient,
  isSupabaseAdminConfigured,
  isSupabaseConfigured,
} from '@/lib/supabase/client';
import { getEmployeeByEmailRepo } from '@/lib/server/workforce-repo';

export async function POST(req: NextRequest) {
  try {
    if (isProductionEnv() && (!isSupabaseConfigured() || !isSupabaseAdminConfigured())) {
      return NextResponse.json(
        { error: 'Supabase Auth and database configuration are required in production.' },
        { status: 503 }
      );
    }

    const body = (await req.json()) as { email?: string; password?: string };
    const email = (body.email || '').trim().toLowerCase();
    const password = body.password || '';

    if (!email || !password) {
      return NextResponse.json(
        { error: 'Email and password are required.' },
        { status: 400 }
      );
    }

    const employee = await getEmployeeByEmailRepo(email);
    if (!employee) {
      return NextResponse.json({ error: 'Invalid credentials.' }, { status: 401 });
    }

    if (
      employee.accountStatus === 'Deactivated' ||
      employee.employmentStatus === 'Archived'
    ) {
      return NextResponse.json(
        { error: 'This account has been deactivated or archived.' },
        { status: 403 }
      );
    }

    if (employee.accountStatus === 'Invited') {
      return NextResponse.json(
        { error: 'Account is pending activation. Please use your invitation link.' },
        { status: 403 }
      );
    }

    const supabase = getSupabaseClient();
    if (supabase) {
      const { data, error } = await supabase.auth.signInWithPassword({ email, password });
      if (error || !data.user) {
        return NextResponse.json(
          { error: error?.message || 'Invalid credentials.' },
          { status: 401 }
        );
      }

      // Authoritative identity verification: Supabase Auth user ID must match employee.authUserId
      if (!employee.authUserId || employee.authUserId !== data.user.id) {
        return NextResponse.json(
          { error: 'Account identity mismatch. Contact an administrator.' },
          { status: 403 }
        );
      }
    } else {
      if (isProductionEnv()) {
        return NextResponse.json(
          { error: 'Local authentication is disabled in production.' },
          { status: 503 }
        );
      }
      const db = readWorkforceDb();
      const account = db.accounts.find((a) => a.employeeId === employee.id);
      if (!account || !verifyPassword(password, account.passwordHash)) {
        return NextResponse.json({ error: 'Invalid credentials.' }, { status: 401 });
      }
    }

    const token = signSessionToken({
      employeeId: employee.id,
      email: employee.email,
      role: employee.role,
    });

    const res = NextResponse.json({
      user: {
        id: employee.id,
        employeeCode: employee.employeeCode,
        fullName: employee.fullName,
        email: employee.email,
        role: employee.role,
        designation: employee.designation,
      },
    });

    res.cookies.set(SESSION_COOKIE_NAME, token, getSessionCookieOptions());
    return res;
  } catch {
    return NextResponse.json({ error: 'Authentication failed.' }, { status: 500 });
  }
}
