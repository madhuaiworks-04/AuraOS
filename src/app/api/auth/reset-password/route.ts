import { NextRequest, NextResponse } from 'next/server';
import {
  hashPassword,
  isProductionEnv,
  signResetToken,
  verifyResetToken,
} from '@/lib/server/auth-crypto';
import { readWorkforceDb, writeWorkforceDb } from '@/lib/server/workforce-store';
import { getSupabaseClient, isSupabaseConfigured } from '@/lib/supabase/client';

export async function POST(req: NextRequest) {
  try {
    if (isProductionEnv() && !isSupabaseConfigured()) {
      return NextResponse.json(
        { error: 'Supabase Auth is required in production.' },
        { status: 503 }
      );
    }

    const body = (await req.json()) as {
      email?: string;
      resetToken?: string;
      newPassword?: string;
    };

    const supabase = getSupabaseClient();
    if (supabase && !body.resetToken) {
      const email = (body.email || '').trim().toLowerCase();
      if (!email) {
        return NextResponse.json({ error: 'Email is required.' }, { status: 400 });
      }
      const appUrl = (process.env.NEXT_PUBLIC_APP_URL?.trim() || req.nextUrl.origin).replace(/\/+$/, '');
      const { error } = await supabase.auth.resetPasswordForEmail(email, {
        redirectTo: `${appUrl}/reset-password`,
      });
      if (error) {
        return NextResponse.json({ error: error.message }, { status: 400 });
      }
      return NextResponse.json({
        ok: true,
        message: 'Password reset instructions sent via Supabase Auth.',
      });
    }

    if (isProductionEnv()) {
      return NextResponse.json(
        { error: 'Local password reset is disabled in production.' },
        { status: 503 }
      );
    }

    const db = readWorkforceDb();

    // Confirm reset using a verified, single-use signed resetToken
    if (body.resetToken || body.newPassword) {
      if (!body.resetToken || !body.newPassword || body.newPassword.length < 8) {
        return NextResponse.json(
          { error: 'A valid reset token and password (min 8 chars) are required.' },
          { status: 400 }
        );
      }

      const payload = verifyResetToken(body.resetToken);
      if (!payload) {
        return NextResponse.json(
          { error: 'Reset token is invalid or expired.' },
          { status: 400 }
        );
      }

      const tokenRecord = db.passwordResetTokens.find((t) => t.jti === payload.jti);
      if (
        !tokenRecord ||
        tokenRecord.usedAt !== null ||
        new Date(tokenRecord.expiresAt) < new Date()
      ) {
        return NextResponse.json(
          { error: 'Reset token has already been used or expired.' },
          { status: 400 }
        );
      }

      const acc = db.accounts.find((a) => a.employeeId === payload.employeeId);
      const nextHash = hashPassword(body.newPassword);
      if (acc) {
        acc.passwordHash = nextHash;
      } else {
        db.accounts.push({
          employeeId: payload.employeeId,
          email: payload.email,
          passwordHash: nextHash,
        });
      }

      tokenRecord.usedAt = new Date().toISOString();
      writeWorkforceDb(db);
      return NextResponse.json({
        ok: true,
        message: 'Password updated securely and reset token invalidated.',
      });
    }

    // Request a new reset token
    const email = (body.email || '').trim().toLowerCase();
    if (!email) {
      return NextResponse.json({ error: 'Email is required.' }, { status: 400 });
    }

    const emp = db.employees.find((e) => e.email.toLowerCase() === email);
    if (!emp) {
      return NextResponse.json({
        ok: true,
        message: 'If an account exists for that email, a reset token has been issued.',
      });
    }

    const { token, jti, expiresAt } = signResetToken(emp.id, emp.email);
    db.passwordResetTokens.push({
      jti,
      employeeId: emp.id,
      expiresAt,
      usedAt: null,
    });
    writeWorkforceDb(db);

    return NextResponse.json({
      ok: true,
      message: 'Password reset token issued (development mode).',
      // Only returned in non-production for local testing
      devResetToken: token,
    });
  } catch {
    return NextResponse.json({ error: 'Password reset failed.' }, { status: 500 });
  }
}
