import { addDays, financialYear, type IsoDate } from './dates';
import { gstinCheckChar } from './gst';
import { taxBasis } from './invoice';
import type { AppData, Business, Customer, Invoice, Language, LineItem } from './types';

/**
 * Made-up data for trying the app. Every name is invented, customers have no
 * phone numbers (so no message can reach a real person) and the UPI ID uses
 * the reserved-looking handle "@example", which no UPI app will pay.
 */
export function sampleData(today: IsoDate, language: Language): AppData {
  const first14 = '29ABCDE1234F1Z';
  const stamp = `${today}T09:00:00.000Z`;
  const business: Business = {
    name: 'Sample Kirana Store',
    address: '12, 4th Cross, Basavanagudi, Bengaluru 560004',
    phone: '',
    gstin: `${first14}${gstinCheckChar(first14)}`,
    stateCode: '29',
    upiId: 'sample.kirana@example',
    invoicePrefix: 'SMP',
    paymentTermDays: 15,
    roundTotals: true,
  };
  const customer = (id: string, name: string, stateCode: Customer['stateCode'], lang: Language, address: string): Customer => ({
    id,
    name,
    phone: '',
    address,
    gstin: '',
    stateCode,
    language: lang,
    createdAt: stamp,
  });
  const item = (id: string, description: string, qty: number, unit: string, rupees: number, rateBp: LineItem['gstRateBp'], hsn: string): LineItem => ({
    id,
    description,
    quantityMilli: qty * 1000,
    unit,
    unitPricePaise: rupees * 100,
    gstRateBp: rateBp,
    hsn,
  });
  const invoice = (id: string, seq: number, buyer: Customer, issueOffset: number, dueOffset: number, items: LineItem[]): Invoice => ({
    id,
    number: `SMP/${financialYear(addDays(today, issueOffset))}/${String(seq).padStart(3, '0')}`,
    customerId: buyer.id,
    ...taxBasis(business, buyer),
    issueDate: addDays(today, issueOffset),
    dueDate: addDays(today, dueOffset),
    items,
    notes: '',
    payments: [],
    reminders: [],
    createdAt: stamp,
    updatedAt: stamp,
  });

  const ravi = customer('sample-c1', 'Ravi Kumar', '29', 'kn', 'Jayanagar, Bengaluru');
  const meena = customer('sample-c2', 'Meena Traders', '29', 'hi', 'Chickpet, Bengaluru');
  const anand = customer('sample-c3', 'Anand Mess', '33', 'en', 'Hosur, Tamil Nadu');
  const customers = [ravi, meena, anand];

  const overdueLong = invoice('sample-i1', 1, ravi, -40, -25, [
    item('sample-l1', 'Sona masoori rice', 25, 'kg', 62, 500, '1006'),
    item('sample-l2', 'Toor dal', 5, 'kg', 150, 500, '0713'),
  ]);
  const overduePartial = invoice('sample-i2', 2, meena, -10, -3, [
    item('sample-l3', 'Sunflower oil 15 L tin', 2, 'tin', 2100, 500, '1512'),
    item('sample-l4', 'Steel storage box', 4, 'pc', 350, 1800, '7323'),
  ]);
  overduePartial.payments.push({ id: 'sample-p1', date: addDays(today, -2), amountPaise: 200_000, mode: 'upi', note: '' });
  const dueToday = invoice('sample-i3', 3, meena, -7, 0, [item('sample-l5', 'Sugar', 10, 'kg', 46, 500, '1701')]);
  const upcoming = invoice('sample-i4', 4, anand, -5, 10, [
    item('sample-l6', 'Basmati rice', 50, 'kg', 95, 500, '1006'),
    item('sample-l7', 'Cleaning liquid 5 L', 3, 'can', 480, 1800, '3402'),
  ]);
  const paid = invoice('sample-i5', 5, ravi, -1, 14, [item('sample-l8', 'Ragi flour', 5, 'kg', 55, 0, '1102')]);
  paid.payments.push({ id: 'sample-p2', date: today, amountPaise: 27_500, mode: 'cash', note: '' });

  return {
    version: 1,
    language,
    sample: true,
    lastBackup: null,
    business,
    customers,
    invoices: [overdueLong, overduePartial, dueToday, upcoming, paid],
  };
}

