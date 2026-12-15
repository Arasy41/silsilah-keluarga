import { hashNIK, parseNIK } from './nik.util';

describe('NIK Utility (parseNIK & hashNIK)', () => {
  const TEST_SECRET = 'test-pepper-secret-key-12345';

  describe('parseNIK', () => {
    it('parses a valid male NIK correctly (1900s birth year)', () => {
      const result = parseNIK('3273011508900001', 2026);
      expect(result).toEqual({
        valid: true,
        gender: 'MALE',
        birthDate: '1990-08-15',
        provinceCode: '32',
        regencyCode: '73',
        districtCode: '01',
        last4: '0001',
      });
    });

    it('parses a valid female NIK with +40 day rule correctly', () => {
      // Day 17 + 40 = 57, Month 04, Year 1995
      const result = parseNIK('3171055704950004', 2026);
      expect(result).toEqual({
        valid: true,
        gender: 'FEMALE',
        birthDate: '1995-04-17',
        provinceCode: '31',
        regencyCode: '71',
        districtCode: '05',
        last4: '0004',
      });
    });

    it('parses a 2000s birth year correctly', () => {
      // Day 05, Month 12, Year 2018 -> 051218
      const result = parseNIK('3201020512180009', 2026);
      expect(result.valid).toBe(true);
      if (result.valid) {
        expect(result.gender).toBe('MALE');
        expect(result.birthDate).toBe('2018-12-05');
      }
    });

    it('accepts leap day Feb 29 on a leap year for female (+40 => 69)', () => {
      const result = parseNIK('3273016902000002', 2026);
      expect(result.valid).toBe(true);
      if (result.valid) {
        expect(result.gender).toBe('FEMALE');
        expect(result.birthDate).toBe('2000-02-29');
      }
    });

    it('rejects Feb 29 on a non-leap year', () => {
      const result = parseNIK('3273012902990001', 2026);
      expect(result.valid).toBe(false);
    });

    it('rejects NIK shorter or longer than 16 digits', () => {
      expect(parseNIK('327301150890001').valid).toBe(false);
      expect(parseNIK('32730115089000012').valid).toBe(false);
    });

    it('rejects non-numeric NIK', () => {
      expect(parseNIK('327301150890000A').valid).toBe(false);
      expect(parseNIK('').valid).toBe(false);
    });

    it('rejects invalid day (>31 for male or >71 for female) and invalid month', () => {
      expect(parseNIK('3273013201900001').valid).toBe(false); // day 32
      expect(parseNIK('3273017201900001').valid).toBe(false); // female day 32
      expect(parseNIK('3273011513900001').valid).toBe(false); // month 13
      expect(parseNIK('3273013104900001').valid).toBe(false); // April 31
    });

    it('rejects zeroed region codes', () => {
      expect(parseNIK('0073011508900001').valid).toBe(false);
      expect(parseNIK('3200011508900001').valid).toBe(false);
      expect(parseNIK('3273001508900001').valid).toBe(false);
    });
  });

  describe('hashNIK', () => {
    it('hashes a valid NIK deterministically with HMAC-SHA256 and extracts last4', () => {
      const nik = '3273015704958821';
      const first = hashNIK(nik, TEST_SECRET);
      const second = hashNIK(nik, TEST_SECRET);

      expect(first.nikHash).toHaveLength(64);
      expect(first.nikHash).toMatch(/^[a-f0-9]{64}$/);
      expect(first.nikHash).toBe(second.nikHash);
      expect(first.nikHash).not.toContain(nik);
      expect(first.nikLast4).toBe('8821');
    });

    it('produces different hashes for different secrets', () => {
      const nik = '3273011508900001';
      const h1 = hashNIK(nik, 'secret-one');
      const h2 = hashNIK(nik, 'secret-two');
      expect(h1.nikHash).not.toBe(h2.nikHash);
    });

    it('throws error when NIK is invalid', () => {
      expect(() => hashNIK('12345', TEST_SECRET)).toThrow();
    });

    it('throws error when secret is missing', () => {
      const prev = process.env.NIK_HASH_SECRET;
      delete process.env.NIK_HASH_SECRET;
      try {
        expect(() => hashNIK('3273011508900001', '')).toThrow();
      } finally {
        if (prev !== undefined) process.env.NIK_HASH_SECRET = prev;
      }
    });
  });
});
