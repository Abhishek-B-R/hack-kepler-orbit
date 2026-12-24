import { describe, expect, it } from 'vitest';
import { itemKey, knownItems, MAX_SUGGESTED_ITEMS } from '../../src/domain/invoice';
import { invoice, item } from './fixtures';

describe('item names', () => {
  it('ignore case, outer spaces and repeated inner spaces', () => {
    expect(itemKey('  Toor   Dal ')).toBe('toor dal');
    expect(itemKey('TOOR DAL')).toBe(itemKey('toor dal'));
    expect(itemKey('चावल')).toBe('चावल');
  });
});

describe('known items', () => {
  it('is empty when there are no bills', () => {
    expect(knownItems([])).toEqual([]);
  });

  it('keeps the unit, rate, GST and HSN code from the newest bill for each name', () => {
    const older = invoice({ id: 'a', issueDate: '2026-11-01', items: [{ ...item, unitPricePaise: 4500 }] });
    const newer = invoice({ id: 'b', issueDate: '2026-12-01', items: [{ ...item, description: ' rice ', unitPricePaise: 5200, gstRateBp: 0, hsn: '10063020' }] });
    expect(knownItems([older, newer])).toEqual([{ description: 'rice', unit: 'kg', unitPricePaise: 5200, gstRateBp: 0, hsn: '10063020' }]);
    // Order of the input does not matter.
    expect(knownItems([newer, older])).toEqual(knownItems([older, newer]));
  });

  it('breaks a tie on the bill date with the most recently saved bill', () => {
    const first = invoice({ id: 'a', updatedAt: '2026-12-01T09:00:00.000Z', items: [{ ...item, unitPricePaise: 100 }] });
    const edited = invoice({ id: 'b', updatedAt: '2026-12-01T10:00:00.000Z', items: [{ ...item, unitPricePaise: 200 }] });
    expect(knownItems([first, edited])[0]?.unitPricePaise).toBe(200);
  });

  it('records no GST rate for items from plain bills', () => {
    const plain = invoice({ taxMode: 'none', sellerGstin: '', items: [{ ...item, gstRateBp: 0 }] });
    expect(knownItems([plain])[0]?.gstRateBp).toBeNull();
  });

  it('lists newest items first and stops at the limit', () => {
    const items = Array.from({ length: 5 }, (_, i) => ({ ...item, id: `l${i}`, description: `Item ${i}` }));
    const old = invoice({ id: 'old', issueDate: '2026-10-01', items: [{ ...item, description: 'Old item' }] });
    const recent = invoice({ id: 'new', issueDate: '2026-12-10', items });
    expect(knownItems([old, recent]).map((k) => k.description)).toEqual(['Item 0', 'Item 1', 'Item 2', 'Item 3', 'Item 4', 'Old item']);
    expect(knownItems([old, recent], 2)).toHaveLength(2);
  });

  it('remembers every item by default, more than the suggestion list shows', () => {
    const many = Array.from({ length: MAX_SUGGESTED_ITEMS + 50 }, (_, i) => ({ ...item, id: `l${i}`, description: `Item ${i}` }));
    const items = knownItems([invoice({ items: many })]);
    expect(items).toHaveLength(MAX_SUGGESTED_ITEMS + 50);
    expect(items.at(-1)?.description).toBe(`Item ${MAX_SUGGESTED_ITEMS + 49}`);
  });

  it('skips blank names', () => {
    expect(knownItems([invoice({ items: [{ ...item, description: '   ' }] })])).toEqual([]);
  });
});
