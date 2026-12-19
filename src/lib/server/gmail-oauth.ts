import crypto from 'node:crypto';
import { getSessionSecret } from './auth-crypto';

export const GMAIL_OAUTH_SCOPES = [
  'https://www.googleapis.com/auth/gmail.readonly',
  'https://www.googleapis.com/auth/gmail.send',
  'https://www.googleapis.com/auth/gmail.modify',
  'https://www.googleapis.com/auth/userinfo.email',
];

export function isGoogleOAuthConfigured(): boolean {
  return Boolean(
    process.env.GOOGLE_CLIENT_ID?.trim() &&
      process.env.GOOGLE_CLIENT_SECRET?.trim() &&
      (process.env.GOOGLE_REDIRECT_URI?.trim() || process.env.NEXT_PUBLIC_APP_URL?.trim())
  );
}

export function getGoogleRedirectUri(): string {
  if (process.env.GOOGLE_REDIRECT_URI?.trim()) {
    return process.env.GOOGLE_REDIRECT_URI.trim();
  }
  const base = process.env.NEXT_PUBLIC_APP_URL?.trim() || 'http://localhost:3000';
  return `${base.replace(/\/$/, '')}/api/inbox/gmail/callback`;
}

function getEncryptionKey(): Buffer {
  const raw = process.env.GMAIL_TOKEN_ENCRYPTION_KEY?.trim() || getSessionSecret();
  return crypto.createHash('sha256').update(raw).digest();
}

export function encryptGmailToken(plaintext: string): string {
  const key = getEncryptionKey();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${iv.toString('base64url')}.${tag.toString('base64url')}.${encrypted.toString('base64url')}`;
}

export function decryptGmailToken(ciphertext: string): string {
  const parts = ciphertext.split('.');
  if (parts.length !== 3) throw new Error('Invalid encrypted token format.');
  const [ivB64, tagB64, dataB64] = parts;
  const key = getEncryptionKey();
  const decipher = crypto.createDecipheriv(
    'aes-256-gcm',
    key,
    Buffer.from(ivB64, 'base64url')
  );
  decipher.setAuthTag(Buffer.from(tagB64, 'base64url'));
  const decrypted = Buffer.concat([
    decipher.update(Buffer.from(dataB64, 'base64url')),
    decipher.final(),
  ]);
  return decrypted.toString('utf8');
}

export function createSignedGmailState(employeeId: string): string {
  const payload = Buffer.from(
    JSON.stringify({
      sub: employeeId,
      nonce: crypto.randomBytes(16).toString('hex'),
      exp: Date.now() + 10 * 60 * 1000,
    })
  ).toString('base64url');
  const sig = crypto
    .createHmac('sha256', getSessionSecret())
    .update(payload)
    .digest('base64url');
  return `${payload}.${sig}`;
}

export function verifySignedGmailState(state: string): { employeeId: string } | null {
  const parts = state.split('.');
  if (parts.length !== 2) return null;
  const [payload, sig] = parts;
  const expected = crypto
    .createHmac('sha256', getSessionSecret())
    .update(payload)
    .digest('base64url');
  if (!crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) {
    return null;
  }
  const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as {
    sub?: string;
    exp?: number;
  };
  if (!parsed.sub || !parsed.exp || parsed.exp < Date.now()) {
    return null;
  }
  return { employeeId: parsed.sub };
}

export function buildGoogleOAuthUrl(employeeId: string): string {
  if (!isGoogleOAuthConfigured()) {
    throw new Error('SERVICE_UNAVAILABLE:Google OAuth credentials are not configured.');
  }
  const params = new URLSearchParams({
    client_id: process.env.GOOGLE_CLIENT_ID!,
    redirect_uri: getGoogleRedirectUri(),
    response_type: 'code',
    access_type: 'offline',
    prompt: 'consent',
    scope: GMAIL_OAUTH_SCOPES.join(' '),
    state: createSignedGmailState(employeeId),
  });
  return `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`;
}

export async function exchangeGoogleCodeForTokens(code: string) {
  if (!isGoogleOAuthConfigured()) {
    throw new Error('SERVICE_UNAVAILABLE:Google OAuth credentials are not configured.');
  }
  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      code,
      client_id: process.env.GOOGLE_CLIENT_ID!,
      client_secret: process.env.GOOGLE_CLIENT_SECRET!,
      redirect_uri: getGoogleRedirectUri(),
      grant_type: 'authorization_code',
    }),
  });
  if (!res.ok) {
    throw new Error('BAD_REQUEST:Failed to exchange Google OAuth authorization code.');
  }
  return (await res.json()) as {
    access_token: string;
    refresh_token?: string;
    expires_in: number;
    scope?: string;
  };
}

export async function refreshGoogleAccessToken(refreshToken: string) {
  if (!isGoogleOAuthConfigured()) {
    throw new Error('SERVICE_UNAVAILABLE:Google OAuth credentials are not configured.');
  }
  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      refresh_token: refreshToken,
      client_id: process.env.GOOGLE_CLIENT_ID!,
      client_secret: process.env.GOOGLE_CLIENT_SECRET!,
      grant_type: 'refresh_token',
    }),
  });
  if (!res.ok) {
    throw new Error('BAD_REQUEST:Gmail refresh token is expired or revoked.');
  }
  return (await res.json()) as {
    access_token: string;
    expires_in: number;
  };
}

export async function fetchGoogleUserEmail(accessToken: string): Promise<string> {
  const res = await fetch('https://www.googleapis.com/oauth2/v2/userinfo', {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!res.ok) throw new Error('BAD_REQUEST:Unable to fetch Gmail account email.');
  const data = (await res.json()) as { email?: string };
  if (!data.email) throw new Error('BAD_REQUEST:Google account email missing.');
  return data.email;
}

export async function sendGmailRawMessage(
  accessToken: string,
  input: { to: string; subject: string; body: string; threadId?: string }
) {
  const rawMime = [
    `To: ${input.to}`,
    `Subject: ${input.subject}`,
    'Content-Type: text/plain; charset="UTF-8"',
    '',
    input.body,
  ].join('\r\n');
  const encoded = Buffer.from(rawMime, 'utf8').toString('base64url');
  const res = await fetch('https://gmail.googleapis.com/gmail/v1/users/me/messages/send', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      raw: encoded,
      threadId: input.threadId,
    }),
  });
  if (!res.ok) {
    throw new Error('BAD_REQUEST:Gmail API rejected message send.');
  }
  return (await res.json()) as { id: string; threadId: string };
}
