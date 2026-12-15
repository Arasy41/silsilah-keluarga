import { Gender } from '../types/family';

export interface ParsedNIK {
  valid: true;
  gender: Gender;
  birthDate: string;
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

export function parseNIK(rawNik: string, referenceYear?: number): ParseNIKResult {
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

  let gender: Gender;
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
