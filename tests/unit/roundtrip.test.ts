import { describe, expect, it } from 'vitest';
import { MAX_PAISE, paiseToInput, paiseToPlain, parseRupees } from '../../src/domain/money';
import { formatQuantity, MAX_QUANTITY_MILLI, parseQuantity } from '../../src/domain/invoice';
import { amountInWords } from '../../src/domain/words';

/** Small deterministic generator so failures can be reproduced. */
function* randomInts(seed: number, count: number, max: number): Generator<number> {
  let state = seed;
  for (let i = 0; i < count; i += 1) {
    state = (state * 1_103_515_245 + 12_345) % 2_147_483_648;
    const high = state;
    state = (state * 1_103_515_245 + 12_345) % 2_147_483_648;
    yield (high * 2_147_483_648 + state) % (max + 1);
  }
}

describe('round trips over many values', () => {
  it('paise to text and back is exact', () => {
    for (const paise of [0, 1, 99, 100, MAX_PAISE, ...randomInts(7, 2000, MAX_PAISE)]) {
      expect(parseRupees(paiseToPlain(paise))).toEqual({ ok: true, value: paise });
      expect(parseRupees(paiseToInput(paise))).toEqual({ ok: true, value: paise });
    }
  });

  it('quantities to text and back are exact', () => {
    for (const milli of [1, 999, 1000, MAX_QUANTITY_MILLI, ...Array.from(randomInts(11, 2000, MAX_QUANTITY_MILLI - 1), (n) => n + 1)]) {
      expect(parseQuantity(formatQuantity(milli))).toBe(milli);
    }
  });

  it('amount in words is always complete English', () => {
    for (const paise of randomInts(3, 2000, MAX_PAISE)) {
      expect(amountInWords(paise)).toMatch(/^Rupees [A-Za-z -]+ Only$/u);
      expect(amountInWords(paise)).not.toMatch(/ {2}|undefined/u);
    }
  });
});
