import { verify } from 'node:crypto';
import { AppError } from './model.mjs';

export const termsVersion = '1.0';
export const trialDuration = 30 * 24 * 60 * 60 * 1000;

export function readLicense(token, workspace, publicKey, now = Date.now()) {
  if (!publicKey || typeof token !== 'string' || token.length > 4000) throw new AppError('license_invalid');
  try {
    const segments = token.trim().split('.');
    if (segments.length !== 2 || segments.some(s => !/^[A-Za-z0-9_-]+$/.test(s))) throw new Error();
    const [encoded, signature] = segments;
    if (!verify(null, Buffer.from(encoded), publicKey, Buffer.from(signature, 'base64url'))) throw new Error();
    const grant = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8'));
    if (grant.product !== 'benchnext' || grant.version !== 1 || grant.workspace !== workspace.id ||
        grant.organization !== workspace.name || !Number.isSafeInteger(grant.issued) || grant.issued > now ||
        (grant.expires !== null && (!Number.isSafeInteger(grant.expires) || grant.expires <= now))) throw new Error();
    return grant;
  } catch {
    throw new AppError('license_invalid');
  }
}

export function licenseStatus(workspace, publicKey, now = Date.now()) {
  if (workspace.mode === 'personal') return { state: 'personal', write: true, expires: null };
  if (workspace.license) {
    try {
      const grant = readLicense(workspace.license, workspace, publicKey, now);
      return { state: 'licensed', write: true, expires: grant.expires };
    } catch (error) {
      if (!(error instanceof AppError)) throw error;
    }
  }
  const expires = workspace.started + trialDuration;
  return { state: now < expires ? 'trial' : 'expired', write: now < expires, expires };
}
