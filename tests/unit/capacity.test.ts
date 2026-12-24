import { describe, expect, it } from 'vitest';
import { newId } from '../../src/domain/ids';
import type { Customer, Invoice } from '../../src/domain/types';
import { parseAppData } from '../../src/domain/validate';
import { loadData, saveData, STORAGE_KEY, type KeyValueStorage } from '../../src/store/storage';
import { business, data } from './fixtures';

const ITEMS = [
  ['Rice', '1006'],
  ['Toor dal', '0713'],
  ['Sugar', '1701'],
  ['Sunflower oil', '1512'],
  ['Tea powder', '0902'],
  ['Wheat flour', '1101'],
  ['Salt', '2501'],
  ['Biscuits', '1905'],
] as const;
const CUSTOMERS = 300;
const BILLS = 3000;

class MemoryStorage implements KeyValueStorage {
  readonly map = new Map<string, string>();
  getItem(key: string): string | null {
    return this.map.get(key) ?? null;
  }
  setItem(key: string, value: string): void {
    this.map.set(key, value);
  }
  removeItem(key: string): void {
    this.map.delete(key);
  }
}

function busyShop() {
  const created = '2026-12-01T10:15:30.000Z';
  const customers: Customer[] = Array.from({ length: CUSTOMERS }, (_, n) => ({
    id: newId(),
    name: `Customer ${n + 1}`,
    phone: `98450${String(n).padStart(5, '0')}`,
    address: 'Gandhi Nagar, Bengaluru',
    gstin: '',
    stateCode: '27',
    language: n % 3 === 0 ? 'en' : n % 3 === 1 ? 'hi' : 'kn',
    createdAt: created,
  }));
  const invoices: Invoice[] = Array.from({ length: BILLS }, (_, n) => ({
    id: newId(),
    number: `INV/2026-27/${String(n + 1).padStart(3, '0')}`,
    customerId: customers[n % CUSTOMERS]?.id ?? '',
    taxMode: 'intra',
    placeOfSupply: '27',
    roundTotals: true,
    sellerGstin: business.gstin,
    issueDate: '2026-12-01',
    dueDate: '2026-12-16',
    items: [0, 1].map((k) => ({
      id: newId(),
      description: ITEMS[(n + k) % ITEMS.length]?.[0] ?? 'Rice',
      hsn: ITEMS[(n + k) % ITEMS.length]?.[1] ?? '',
      quantityMilli: 2500,
      unit: 'kg',
      unitPricePaise: 6450,
      gstRateBp: 500,
    })),
    notes: '',
    // Half the bills carry one part payment, as a busy shop's would.
    payments: n % 2 === 0 ? [{ id: newId(), date: '2026-12-10', amountPaise: 10_000, mode: 'upi', note: '' }] : [],
    reminders: [],
    createdAt: created,
    updatedAt: created,
  }));
  return data({ customers, invoices });
}

describe('storage capacity', () => {
  it('3,000 bills with two items each, all with HSN codes, stay under 2.5 MB and load back intact', () => {
    const shop = busyShop();
    expect(parseAppData(shop).ok).toBe(true);
    const storage = new MemoryStorage();
    expect(saveData(storage, shop)).toEqual({ ok: true });
    const bytes = new TextEncoder().encode(storage.getItem(STORAGE_KEY) ?? '').length;
    expect(bytes).toBeLessThan(2_500_000);
    // The README quotes this size (2.33 MB); update it if this changes.
    expect(bytes / 1_000_000).toBeCloseTo(2.33, 2);
    const loaded = loadData(storage, 'en');
    expect(loaded.kind).toBe('ok');
    expect(loaded.kind === 'ok' && loaded.data.invoices).toHaveLength(BILLS);
  });
});
