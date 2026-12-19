import { NextRequest, NextResponse } from 'next/server';
import {
  getSessionCookieOptions,
  hashPassword,
  hashToken,
  isProductionEnv,
  SESSION_COOKIE_NAME,
  signSessionToken,
} from '@/lib/server/auth-crypto';
import { readWorkforceDb, writeWorkforceDb } from '@/lib/server/workforce-store';
import { getSupabaseAdminClient, isSupabaseConfigured } from '@/lib/supabase/client';

export async function POST(req: NextRequest) {
  try {
    if (isProductionEnv() && !isSupabaseConfigured()) {
      return NextResponse.json(
        { error: 'Supabase Auth is required in production.' },
        { status: 503 }
      );
    }

    const body = (await req.json()) as { token?: string; password?: string };
    const rawToken = (body.token || '').trim();
    const password = body.password || '';

    if (!rawToken || password.length < 8) {
      return NextResponse.json(
        { error: 'Valid invitation token and password (min 8 chars) are required.' },
        { status: 400 }
      );
    }

    const hashed = hashToken(rawToken);
    const supabaseAdmin = getSupabaseAdminClient();

    if (supabaseAdmin) {
      const { data: inv } = await supabaseAdmin
        .from('employee_invitations')
        .select('*')
        .eq('token_hash', hashed)
        .is('accepted_at', null)
        .maybeSingle();

      if (!inv || new Date(inv.expires_at) < new Date()) {
        return NextResponse.json(
          { error: 'Invitation token is invalid or expired.' },
          { status: 400 }
        );
      }

      const { data: employee } = await supabaseAdmin
        .from('employees')
        .select('*')
        .eq('id', inv.employee_id)
        .maybeSingle();

      if (!employee) {
        return NextResponse.json({ error: 'Employee record not found.' }, { status: 404 });
      }

      if (employee.auth_user_id || employee.account_status === 'Active') {
        return NextResponse.json(
          { error: 'This employee account is already activated.' },
          { status: 409 }
        );
      }

      const { data: authUser, error: authErr } = await supabaseAdmin.auth.admin.createUser({
        email: employee.email,
        password,
        email_confirm: true,
      });

      if (authErr || !authUser.user) {
        return NextResponse.json(
          { error: authErr?.message || 'Failed to provision Supabase Auth user.' },
          { status: 400 }
        );
      }

      const now = new Date().toISOString();
      await supabaseAdmin
        .from('employees')
        .update({
          auth_user_id: authUser.user.id,
          account_status: 'Active',
          updated_at: now,
        })
        .eq('id', employee.id);

      await supabaseAdmin
        .from('employee_invitations')
        .update({ accepted_at: now })
        .eq('id', inv.id);

      const sessionToken = signSessionToken({
        employeeId: employee.id,
        email: employee.email,
        role: employee.role_id,
      });

      const res = NextResponse.json({
        activated: true,
        email: employee.email,
        fullName: employee.full_name,
      });
      res.cookies.set(SESSION_COOKIE_NAME, sessionToken, getSessionCookieOptions());
      return res;
    }

    if (isProductionEnv()) {
      return NextResponse.json(
        { error: 'Local activation store is disabled in production.' },
        { status: 503 }
      );
    }

    const db = readWorkforceDb();
    const inv = db.invitations.find((i) => i.tokenHash === hashed && !i.acceptedAt);
    if (!inv || new Date(inv.expiresAt) < new Date()) {
      return NextResponse.json(
        { error: 'Invitation token is invalid or expired.' },
        { status: 400 }
      );
    }

    const employee = db.employees.find((e) => e.id === inv.employeeId);
    if (!employee) {
      return NextResponse.json({ error: 'Employee record not found.' }, { status: 404 });
    }

    const passwordHash = hashPassword(password);
    const existingAcc = db.accounts.find((a) => a.employeeId === employee.id);
    if (existingAcc) {
      existingAcc.passwordHash = passwordHash;
    } else {
      db.accounts.push({
        employeeId: employee.id,
        email: employee.email,
        passwordHash,
      });
    }

    employee.accountStatus = 'Active';
    employee.updatedAt = new Date().toISOString();
    inv.acceptedAt = new Date().toISOString();
    writeWorkforceDb(db);

    const sessionToken = signSessionToken({
      employeeId: employee.id,
      email: employee.email,
      role: employee.role,
    });

    const res = NextResponse.json({
      activated: true,
      email: employee.email,
      fullName: employee.fullName,
    });
    res.cookies.set(SESSION_COOKIE_NAME, sessionToken, getSessionCookieOptions());
    return res;
  } catch {
    return NextResponse.json({ error: 'Activation failed.' }, { status: 500 });
  }
}
