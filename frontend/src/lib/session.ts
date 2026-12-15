const OWNER_ID_KEY = 'silsilah_owner_id';
const BACKED_UP_KEY = 'silsilah_session_key_backed_up';
const BANNER_DISMISSED_KEY = 'silsilah_session_banner_dismissed';

const UUID_V4_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function isValidUuidV4(value: string): boolean {
  return UUID_V4_REGEX.test(value.trim());
}

function generateUuidV4(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

export function getOrCreateOwnerId(): string {
  try {
    const existing = localStorage.getItem(OWNER_ID_KEY);
    if (existing && isValidUuidV4(existing)) {
      return existing.trim().toLowerCase();
    }
    const created = generateUuidV4().toLowerCase();
    localStorage.setItem(OWNER_ID_KEY, created);
    return created;
  } catch {
    return generateUuidV4().toLowerCase();
  }
}

export function setOwnerId(nextOwnerId: string): string {
  const normalized = nextOwnerId.trim().toLowerCase();
  if (!isValidUuidV4(normalized)) {
    throw new Error('Format Kunci Sesi tidak valid. Harus berupa UUID v4.');
  }
  try {
    localStorage.setItem(OWNER_ID_KEY, normalized);
    localStorage.removeItem(BANNER_DISMISSED_KEY);
  } catch {
    // ignore storage quota errors
  }
  return normalized;
}

export function isSessionKeyBackedUp(): boolean {
  try {
    return localStorage.getItem(BACKED_UP_KEY) === 'true';
  } catch {
    return false;
  }
}

export function markSessionKeyBackedUp(): void {
  try {
    localStorage.setItem(BACKED_UP_KEY, 'true');
  } catch {
    // ignore
  }
}

export function isSessionBannerDismissed(): boolean {
  try {
    return localStorage.getItem(BANNER_DISMISSED_KEY) === 'true';
  } catch {
    return false;
  }
}

export function dismissSessionBanner(): void {
  try {
    localStorage.setItem(BANNER_DISMISSED_KEY, 'true');
  } catch {
    // ignore
  }
}
