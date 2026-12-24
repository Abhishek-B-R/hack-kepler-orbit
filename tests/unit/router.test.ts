import { describe, expect, it } from 'vitest';
import { href, parseHash } from '../../src/ui/router';

describe('parseHash', () => {
  it.each([
    ['', { name: 'dues' }],
    ['#/', { name: 'dues' }],
    ['#/bills', { name: 'bills' }],
    ['#/bills/new', { name: 'newBill', customerId: null }],
    ['#/bills/new?customer=c-1', { name: 'newBill', customerId: 'c-1' }],
    ['#/bills/new?customer=<x>', { name: 'newBill', customerId: null }],
    ['#/bills/abc-123', { name: 'bill', id: 'abc-123' }],
    ['#/bills/abc/edit', { name: 'editBill', id: 'abc' }],
    ['#/bills/abc/remind', { name: 'remind', id: 'abc' }],
    ['#/customers', { name: 'customers' }],
    ['#/customers/new?next=newBill', { name: 'newCustomer', next: 'newBill' }],
    ['#/customers/new?next=evil', { name: 'newCustomer', next: null }],
    ['#/customers/c1', { name: 'customer', id: 'c1' }],
    ['#/settings', { name: 'settings' }],
    ['#/bills/abc/delete', { name: 'notFound' }],
    ['#/bills/a%20b', { name: 'notFound' }],
    ['#/nope', { name: 'notFound' }],
    ['#/settings/x', { name: 'notFound' }],
  ])('%s', (hash, route) => {
    expect(parseHash(hash)).toEqual(route);
  });

  it('round trips the links it builds', () => {
    expect(parseHash(href.bill('x1'))).toEqual({ name: 'bill', id: 'x1' });
    expect(parseHash(href.newBill('c9'))).toEqual({ name: 'newBill', customerId: 'c9' });
    expect(parseHash(href.newCustomer('newBill'))).toEqual({ name: 'newCustomer', next: 'newBill' });
  });
});
