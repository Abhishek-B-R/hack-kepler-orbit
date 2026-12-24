import { describe, expect, it } from 'vitest';
import { formatRupees, MAX_PAISE, paiseToInput, paiseToPlain, parseRupees, roundDiv } from '../../src/domain/money';
import { amountInWords, integerToIndianWords } from '../../src/domain/words';

describe('parseRupees', () => {
  it.each([
    ['499', 49_900],
    ['12.5', 1250],
    ['12.50', 1250],
    ['0.05', 5],
    ['1,25,000.50', 12_500_050],
    ['125,000', 12_500_000],
    ['₹ 99', 9900],
    ['Rs. 10', 1000],
    ['  7 ', 700],
    ['10.', 1000],
  ])('parses %s', (input, expected) => {
    expect(parseRupees(input)).toEqual({ ok: true, value: expected });
  });

  it.each([
    ['', 'empty'],
    ['   ', 'empty'],
    ['-5', 'invalid'],
    ['1e5', 'invalid'],
    ['abc', 'invalid'],
    ['.5', 'invalid'],
    ['1.234', 'tooManyDecimals'],
    ['10000000000000', 'tooLarge'],
  ])('rejects %s as %s', (input, error) => {
    expect(parseRupees(input)).toEqual({ ok: false, error });
  });

  it('accepts exactly the maximum and rejects one paisa more', () => {
    expect(parseRupees('1000000000')).toEqual({ ok: true, value: MAX_PAISE });
    expect(parseRupees('1000000000.01')).toEqual({ ok: false, error: 'tooLarge' });
  });
});

describe('formatting', () => {
  it('uses Indian digit grouping', () => {
    expect(formatRupees(12_500_050)).toBe('₹1,25,000.50');
    expect(formatRupees(0)).toBe('₹0.00');
    expect(formatRupees(-150)).toBe('-₹1.50');
    expect(formatRupees(MAX_PAISE)).toBe('₹1,00,00,00,000.00');
  });

  it('gives plain values for links and inputs', () => {
    expect(paiseToPlain(5)).toBe('0.05');
    expect(paiseToPlain(123_456)).toBe('1234.56');
    expect(paiseToInput(49_900)).toBe('499');
    expect(paiseToInput(1250)).toBe('12.50');
  });
});

describe('roundDiv', () => {
  it('rounds half away from zero', () => {
    expect(roundDiv(5n, 10n)).toBe(1n);
    expect(roundDiv(4n, 10n)).toBe(0n);
    expect(roundDiv(15n, 10n)).toBe(2n);
    expect(roundDiv(-15n, 10n)).toBe(-2n);
  });

  it('rejects a zero denominator', () => {
    expect(() => roundDiv(1n, 0n)).toThrow(RangeError);
  });
});

describe('amount in words', () => {
  it.each([
    [0, 'Zero'],
    [7, 'Seven'],
    [21, 'Twenty-One'],
    [100, 'One Hundred'],
    [1005, 'One Thousand Five'],
    [99_999, 'Ninety-Nine Thousand Nine Hundred Ninety-Nine'],
    [1_00_000, 'One Lakh'],
    [1_25_000, 'One Lakh Twenty-Five Thousand'],
    [10_00_00_000, 'Ten Crore'],
    [100_00_00_000, 'One Hundred Crore'],
    [12_34_56_789, 'Twelve Crore Thirty-Four Lakh Fifty-Six Thousand Seven Hundred Eighty-Nine'],
  ])('%i is %s', (n, words) => {
    expect(integerToIndianWords(n)).toBe(words);
  });

  it('adds rupees and paise', () => {
    expect(amountInWords(12_500_050)).toBe('Rupees One Lakh Twenty-Five Thousand and Fifty Paise Only');
    expect(amountInWords(100)).toBe('Rupees One Only');
    expect(amountInWords(5)).toBe('Rupees Zero and Five Paise Only');
  });

  it('rejects negative and fractional input', () => {
    expect(() => amountInWords(-1)).toThrow(RangeError);
    expect(() => integerToIndianWords(1.5)).toThrow(RangeError);
  });
});
