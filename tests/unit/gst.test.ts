import { describe, expect, it } from 'vitest';
import { checkGstin, formatRate, gstinCheckChar, isStateCode, normaliseHsn, STATES } from '../../src/domain/gst';

describe('GSTIN', () => {
  // Widely published sample GSTIN used in GST documentation examples.
  const sample = '27AAPFU0939F1ZV';

  it('computes the published check character', () => {
    expect(gstinCheckChar(sample.slice(0, 14))).toBe('V');
  });

  it('accepts a valid GSTIN and normalises case and spaces', () => {
    expect(checkGstin(` ${sample.toLowerCase()} `)).toEqual({ ok: true, gstin: sample, stateCode: '27' });
  });

  it('rejects a wrong check character', () => {
    expect(checkGstin('27AAPFU0939F1ZW')).toEqual({ ok: false, error: 'checksum' });
  });

  it('rejects a wrong format', () => {
    for (const bad of ['', '27AAPFU0939F1Z', '27AAPFU0939F1ZVX', '2AAAPFU0939F1ZV', '27AAPFU0939F0ZV', '27AAPFU0939F1YV']) {
      expect(checkGstin(bad)).toEqual({ ok: false, error: 'format' });
    }
  });

  it('rejects an unknown state code', () => {
    const first14 = '99AAPFU0939F1Z';
    expect(checkGstin(`${first14}${gstinCheckChar(first14)}`)).toEqual({ ok: false, error: 'state' });
  });
});

describe('states and rates', () => {
  it('has unique two digit codes', () => {
    const codes = STATES.map((s) => s.code);
    expect(new Set(codes).size).toBe(codes.length);
    expect(codes.every((c) => /^\d{2}$/u.test(c))).toBe(true);
    expect(isStateCode('29')).toBe(true);
    expect(isStateCode('28')).toBe(false);
    expect(isStateCode(29)).toBe(false);
  });

  it('formats rates', () => {
    expect(formatRate(1800)).toBe('18%');
    expect(formatRate(25)).toBe('0.25%');
    expect(formatRate(0)).toBe('0%');
  });
});

describe('HSN and SAC codes', () => {
  it('accepts 4, 6 or 8 digits and removes spaces', () => {
    expect(normaliseHsn('1006')).toBe('1006');
    expect(normaliseHsn('0713')).toBe('0713');
    expect(normaliseHsn('998314')).toBe('998314');
    expect(normaliseHsn(' 1006 30 20 ')).toBe('10063020');
  });

  it('treats an empty or blank code as no code', () => {
    expect(normaliseHsn('')).toBe('');
    expect(normaliseHsn('   ')).toBe('');
  });

  it('rejects other lengths, letters and punctuation', () => {
    for (const bad of ['10', '100', '10063', '1006302', '100630201', 'HSN1006', '1006.30', '१००६', '1006-30']) {
      expect(normaliseHsn(bad), bad).toBeNull();
    }
  });
});
