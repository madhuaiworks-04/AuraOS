import fs from 'node:fs';
import path from 'node:path';

export const PRODUCTION_SUPABASE_REF = 'jlewywrjjzkidoapwgfj';

function envLocalTargetsProductionRef() {
  const envLocalPath = path.join(process.cwd(), '.env.local');
  if (!fs.existsSync(envLocalPath)) return false;
  const content = fs.readFileSync(envLocalPath, 'utf8');
  return content.includes(PRODUCTION_SUPABASE_REF);
}

/**
 * Refuses to execute fixture-based or mutating security tests against the
 * Mumbai production/development Supabase project (jlewywrjjzkidoapwgfj).
 */
export function enforceTestEnvironmentGuard() {
  const supabaseUrl = (process.env.NEXT_PUBLIC_SUPABASE_URL || '').trim();
  const stagingRef = (process.env.AURAOS_STAGING_SUPABASE_REF || '').trim();
  const testRef = (process.env.AURAOS_TEST_SUPABASE_REF || '').trim();
  const isolatedEnv = process.env.AURAOS_TEST_ISOLATED_ENV === '1';

  if (
    supabaseUrl.includes(PRODUCTION_SUPABASE_REF) ||
    stagingRef === PRODUCTION_SUPABASE_REF ||
    testRef === PRODUCTION_SUPABASE_REF ||
    (!isolatedEnv && envLocalTargetsProductionRef())
  ) {
    console.error(
      `REFUSED: Target Supabase project (${PRODUCTION_SUPABASE_REF}) is the Mumbai business database. ` +
        'Run fixture/remediation tests only against an isolated local JSON-store server (with AURAOS_TEST_ISOLATED_ENV=1) ' +
        'or a separate staging Supabase project (with AURAOS_STAGING_SUPABASE_REF set).'
    );
    process.exit(1);
  }
}

/**
 * Loads test account credentials from environment variables without ever
 * printing or hardcoding secrets.
 */
export function loadTestCredentials(requiredRoles) {
  const creds = {};
  for (const role of requiredRoles) {
    const upper = role.toUpperCase();
    const email = (
      process.env[`TEST_${upper}_EMAIL`] ||
      process.env[`STAGING_${upper}_EMAIL`] ||
      ''
    ).trim();
    const password =
      process.env[`TEST_${upper}_PASSWORD`] ||
      process.env[`STAGING_${upper}_PASSWORD`] ||
      '';

    if (!email || !password) {
      console.error(
        `FAIL-FAST CONFIG: Missing test credentials for role "${role}". ` +
          `Provide TEST_${upper}_EMAIL and TEST_${upper}_PASSWORD (or STAGING_${upper}_*).`
      );
      process.exit(1);
    }
    creds[role] = { email, password };
  }
  return creds;
}

export function cookieFrom(setCookie) {
  return setCookie ? setCookie.split(';')[0] : '';
}

/**
 * Authenticates a test account and fails immediately if HTTP 200 or a valid
 * auraos_session cookie is not returned, preventing cascading 401 failures.
 */
export async function loginOrFail(baseUrl, roleLabel, credentials) {
  const res = await fetch(`${baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      email: credentials.email,
      password: credentials.password,
    }),
  });
  const setCookie = res.headers.get('set-cookie');
  const json = await res.json().catch(() => ({}));

  if (res.status !== 200) {
    console.error(
      `FAIL-FAST AUTH: Login failed for role "${roleLabel}" (HTTP ${res.status}). ` +
        'Test account is missing, inactive, or credentials do not match the target environment.'
    );
    process.exit(1);
  }

  const cookie = cookieFrom(setCookie);
  if (!cookie || !cookie.startsWith('auraos_session=')) {
    console.error(
      `FAIL-FAST AUTH: Login for role "${roleLabel}" returned HTTP 200 without a valid auraos_session cookie.`
    );
    process.exit(1);
  }

  return { cookie, user: json.user || null };
}
