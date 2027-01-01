import assert from 'node:assert/strict';
import test from 'node:test';
import {
  countOrdersByStatus,
  filterOrders,
  isOrderStatusFilter,
  normalizeOrderQuery,
  orderMatchesQuery,
  phoneSearchDigits,
  type OrderSearchFields,
} from '../src/lib/orderSearch.ts';

const orders: Array<OrderSearchFields & { id: number }> = [
  {
    id: 1,
    orderCode: 'AH-2026-0101',
    customerName: 'Asif Ali',
    customerPhone: '9876543210',
    city: 'Mumbai',
    trackingNumber: 'DTDC123456',
    orderStatus: 'Pending',
  },
  {
    id: 2,
    orderCode: 'AH-2026-0102',
    customerName: 'Fatima Sheikh',
    customerPhone: '919123456789',
    city: 'Surat',
    trackingNumber: '',
    orderStatus: 'Shipped',
  },
  {
    id: 3,
    orderCode: 'AH-2026-0103',
    customerName: 'Ravi Kumar',
    customerPhone: '9000011122',
    city: 'Pune',
    trackingNumber: 'BLUEDART98765',
    orderStatus: 'Cancelled',
  },
  {
    id: 4,
    orderCode: 'AH-2026-0104',
    customerName: 'Asif Khan',
    customerPhone: '8123456780',
    city: 'Delhi',
    trackingNumber: '',
    orderStatus: 'Pending',
  },
];

const ids = (list: Array<{ id: number }>) => list.map((order) => order.id);

test('search text is trimmed, lower-cased and has runs of spaces collapsed', () => {
  assert.equal(normalizeOrderQuery('  Asif   ALI '), 'asif ali');
  assert.equal(normalizeOrderQuery(''), '');
});

test('a phone search keeps the 10-digit mobile number and drops a full +91 prefix', () => {
  assert.equal(phoneSearchDigits('+91 98765 43210'), '9876543210');
  assert.equal(phoneSearchDigits('98765'), '98765');
  assert.equal(phoneSearchDigits('919123456789'), '9123456789');
  // Two digits are not a full country-code form, so nothing is dropped.
  assert.equal(phoneSearchDigits('91'), '91');
});

test('an empty search with the status set to all returns every order', () => {
  assert.deepEqual(ids(filterOrders(orders, '', 'all')), [1, 2, 3, 4]);
  assert.deepEqual(ids(filterOrders(orders, '   ', 'all')), [1, 2, 3, 4]);
});

test('order codes match regardless of letter case', () => {
  assert.deepEqual(ids(filterOrders(orders, 'ah-2026-0102', 'all')), [2]);
  assert.deepEqual(ids(filterOrders(orders, 'AH-2026-0102', 'all')), [2]);
});

test('customer names match a part of the name, and extra spaces are ignored', () => {
  assert.deepEqual(ids(filterOrders(orders, 'asif', 'all')), [1, 4]);
  assert.deepEqual(ids(filterOrders(orders, 'asif  ali', 'all')), [1]);
});

test('phone numbers match in every common form, including one saved with the country code', () => {
  assert.deepEqual(ids(filterOrders(orders, '9876543210', 'all')), [1]);
  assert.deepEqual(ids(filterOrders(orders, '+91 98765 43210', 'all')), [1]);
  // Order 1's phone contains 98765. Order 3's tracking number BLUEDART98765 also matches the text.
  assert.deepEqual(ids(filterOrders(orders, '98765', 'all')), [1, 3]);
  assert.deepEqual(ids(filterOrders(orders, '9123456789', 'all')), [2]);
  assert.deepEqual(ids(filterOrders(orders, '+91 91234 56789', 'all')), [2]);
});

test('three digits are not enough to search phone numbers, but four are', () => {
  // "543" is inside 9876543210, but it is too short to count as a phone search and appears in no other field.
  assert.deepEqual(ids(filterOrders(orders, '543', 'all')), []);
  assert.deepEqual(ids(filterOrders(orders, '5432', 'all')), [1]);
});

test('tracking numbers and cities are searched too', () => {
  assert.deepEqual(ids(filterOrders(orders, 'bluedart', 'all')), [3]);
  assert.deepEqual(ids(filterOrders(orders, 'surat', 'all')), [2]);
});

test('the status filter is applied together with the search text', () => {
  assert.deepEqual(ids(filterOrders(orders, '', 'Pending')), [1, 4]);
  assert.deepEqual(ids(filterOrders(orders, 'asif', 'Pending')), [1, 4]);
  assert.deepEqual(ids(filterOrders(orders, 'asif', 'Shipped')), []);
  assert.deepEqual(ids(filterOrders(orders, '', 'Cancelled')), [3]);
});

test('filtering returns a new list and leaves the orders as they were', () => {
  const before = JSON.stringify(orders);
  const result = filterOrders(orders, 'asif', 'all');
  assert.notEqual(result, orders);
  assert.equal(JSON.stringify(orders), before);
});

test('a single order matches when its fields do', () => {
  assert.equal(orderMatchesQuery(orders[0], 'mumbai'), true);
  assert.equal(orderMatchesQuery(orders[0], 'surat'), false);
});

test('status counts include every status, with zero where there are no orders', () => {
  assert.deepEqual(countOrdersByStatus(orders), {
    Pending: 2,
    Confirmed: 0,
    Processing: 0,
    Shipped: 1,
    Delivered: 0,
    Cancelled: 1,
  });
  assert.deepEqual(countOrdersByStatus([]).Delivered, 0);
});

test('only "all" and the six real statuses are accepted as a status filter', () => {
  assert.equal(isOrderStatusFilter('all'), true);
  assert.equal(isOrderStatusFilter('Shipped'), true);
  assert.equal(isOrderStatusFilter('shipped'), false);
  assert.equal(isOrderStatusFilter('Returned'), false);
  assert.equal(isOrderStatusFilter(''), false);
});
