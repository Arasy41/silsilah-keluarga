import * as crypto from 'crypto';

export type GenderType = 'MALE' | 'FEMALE';

export interface ParsedNIK {
  valid: true;
  gender: GenderType;
  birthDate: string; // YYYY-MM-DD
  provinceCode: string;
  regencyCode: string;
  districtCode: string;
  last4: string;
}

export interface InvalidNIK {
  valid: false;
  error: string;
}

export type ParseNIKResult = ParsedNIK | InvalidNIK;

export interface HashedNIK {
  nikHash: string;
  nikLast4: string;
}

/**
 * Parse and validate an Indonesian 16-digit NIK.
 * - Digits 1-6: Region code (province, regency, district)
 * - Digits 7-8: Birth day (females have +40 added, so 41..71)
 * - Digits 9-10: Birth month (01..12)
 * - Digits 11-12: Birth year (YY)
 * - Digits 13-16: Serial number
 */
export function parseNIK(rawNik: string, referenceYear?: number): ParseNIKResult {
  if (typeof rawNik !== 'string') {
    return { valid: false, error: 'NIK harus berupa string 16 digit angka.' };
  }

  const nik = rawNik.trim();
  if (!/^\d{16}$/.test(nik)) {
    return { valid: false, error: 'NIK harus terdiri dari tepat 16 digit angka.' };
  }

  const provinceCode = nik.slice(0, 2);
  const regencyCode = nik.slice(2, 4);
  const districtCode = nik.slice(4, 6);

  if (provinceCode === '00' || regencyCode === '00' || districtCode === '00') {
    return { valid: false, error: 'Kode wilayah pada 6 digit pertama NIK tidak valid.' };
  }

  const rawDay = parseInt(nik.slice(6, 8), 10);
  const month = parseInt(nik.slice(8, 10), 10);
  const shortYear = parseInt(nik.slice(10, 12), 10);

  let gender: GenderType;
  let day: number;

  if (rawDay > 40) {
    gender = 'FEMALE';
    day = rawDay - 40;
  } else {
    gender = 'MALE';
    day = rawDay;
  }

  if (day < 1 || day > 31) {
    return { valid: false, error: 'Tanggal lahir pada NIK tidak valid.' };
  }

  if (month < 1 || month > 12) {
    return { valid: false, error: 'Bulan lahir pada NIK tidak valid.' };
  }

  const nowYear = referenceYear ?? new Date().getFullYear();
  const currentTwoDigitYear = nowYear % 100;
  const fullYear = shortYear <= currentTwoDigitYear ? 2000 + shortYear : 1900 + shortYear;

  // Validate real calendar date (handles month lengths & leap years)
  const checkDate = new Date(Date.UTC(fullYear, month - 1, day));
  if (
    checkDate.getUTCFullYear() !== fullYear ||
    checkDate.getUTCMonth() !== month - 1 ||
    checkDate.getUTCDate() !== day
  ) {
    return { valid: false, error: 'Kombinasi tanggal lahir pada NIK tidak valid secara kalender.' };
  }

  const mm = String(month).padStart(2, '0');
  const dd = String(day).padStart(2, '0');

  return {
    valid: true,
    gender,
    birthDate: `${fullYear}-${mm}-${dd}`,
    provinceCode,
    regencyCode,
    districtCode,
    last4: nik.slice(-4),
  };
}

/**
 * Hash a validated 16-digit NIK using HMAC-SHA256 with a server-side pepper secret.
 * Raw NIK is never returned or stored.
 */
export function hashNIK(rawNik: string, secret?: string): HashedNIK {
  const parsed = parseNIK(rawNik);
  if (!parsed.valid) {
    throw new Error(parsed.error);
  }

  const pepper = secret ?? process.env.NIK_HASH_SECRET;
  if (!pepper || pepper.trim().length === 0) {
    throw new Error('NIK_HASH_SECRET belum dikonfigurasi di environment.');
  }

  const normalized = rawNik.trim();
  const nikHash = crypto.createHmac('sha256', pepper).update(normalized).digest('hex');

  return {
    nikHash,
    nikLast4: normalized.slice(-4),
  };
}
