import assert from 'node:assert/strict';
import test from 'node:test';
import { computeStoreInsights, istDay, phoneKey, type InsightOrder } from '../src/lib/insights.ts';

const now = new Date('2027-01-20T06:00:00Z');

const orders: InsightOrder[] = [
  {
    orderCode: 'A',
    customerPhone: '+91 98765 43210',
    createdAt: '2027-01-19T10:00:00Z',
    totalAmount: 1000,
    discountAmount: 100,
    couponCode: 'WELCOME10',
    orderStatus: 'Delivered',
    items: [
      { productName: 'Oud 6ml', quantity: 2, lineTotal: 800 },
      { productName: 'Rose 3ml', quantity: 1, lineTotal: 200 },
    ],
  },
  {
    orderCode: 'B',
    customerPhone: '9876543210',
    createdAt: '2027-01-18T10:00:00Z',
    totalAmount: 500,
    discountAmount: 0,
    couponCode: '',
    orderStatus: 'Confirmed',
    items: [
      { productName: 'Oud 6ml', quantity: 1, lineTotal: 400 },
      { productName: 'Musk 3ml', quantity: 1, lineTotal: 100 },
    ],
  },
  {
    orderCode: 'C',
    customerPhone: '9000000001',
    createdAt: '2027-01-10T10:00:00Z',
    totalAmount: 300,
    discountAmount: 0,
    couponCode: '',
    orderStatus: 'Cancelled',
    items: [{ productName: 'Rose 3ml', quantity: 1, lineTotal: 300 }],
  },
  {
    orderCode: 'D',
    customerPhone: '9000000002',
    createdAt: '2026-11-01T10:00:00Z',
    totalAmount: 2000,
    discountAmount: 0,
    couponCode: '',
    orderStatus: 'Delivered',
    items: [{ productName: 'Oud 12ml', quantity: 1, lineTotal: 2000 }],
  },
];

test('phone numbers match across +91, 0 and plain forms', () => {
  assert.equal(phoneKey('+91 98765 43210'), '9876543210');
  assert.equal(phoneKey('09876543210'), '9876543210');
  assert.equal(phoneKey('98765-43210'), '9876543210');
  assert.equal(phoneKey('12'), '12');
  assert.equal(phoneKey(''), '');
});

test('India calendar dates are used, so late-evening UTC orders land on the next day', () => {
  assert.equal(istDay('2027-01-19T20:00:00Z'), '2027-01-20');
  assert.equal(istDay('2027-01-19T10:00:00Z'), '2027-01-19');
});

test('the 30-day window counts placed and sold orders, and leaves out cancelled ones from revenue', () => {
  const insights = computeStoreInsights(orders, now, 30);
  assert.equal(insights.placed, 3, 'A, B and C are inside the window; D is not');
  assert.equal(insights.sales, 2, 'C was cancelled');
  assert.equal(insights.revenue, 1500);
  assert.equal(insights.averageOrderValue, 750);
  assert.equal(insights.cancelledPercent, 33);
});

test('coupon share and the discount given are measured over sales in the window', () => {
  const insights = computeStoreInsights(orders, now, 30);
  assert.equal(insights.couponPercent, 50, 'one of two sales used a code');
  assert.equal(insights.couponDiscount, 100);
});

test('repeat customers are counted all-time, across phone formats, and cancelled orders do not count', () => {
  const insights = computeStoreInsights(orders, now, 30);
  // 9876543210 ordered twice (A and B). 9000000002 ordered once. 9000000001 only cancelled, so not counted.
  assert.equal(insights.customers, 2);
  assert.equal(insights.repeatCustomerPercent, 50);
});

test('top products are ranked by units, then revenue', () => {
  const insights = computeStoreInsights(orders, now, 30);
  assert.deepEqual(
    insights.topProducts.map((product) => [product.productName, product.units, product.revenue]),
    [
      ['Oud 6ml', 3, 1200],
      ['Rose 3ml', 1, 200],
      ['Musk 3ml', 1, 100],
    ],
  );
});

test('the daily series covers 14 India days, oldest first, with revenue on the right day', () => {
  const insights = computeStoreInsights(orders, now, 30);
  assert.equal(insights.dailyRevenue.length, 14);
  assert.equal(insights.dailyRevenue[0]?.day, '2027-01-07');
  assert.equal(insights.dailyRevenue[13]?.day, '2027-01-20');
  const byDay = new Map(insights.dailyRevenue.map((entry) => [entry.day, entry]));
  assert.equal(byDay.get('2027-01-19')?.revenue, 1000);
  assert.equal(byDay.get('2027-01-18')?.orders, 1);
  assert.equal(byDay.get('2027-01-10')?.revenue, 0, 'the cancelled order is not counted in the chart');
  assert.equal(byDay.has('2026-11-01'), false, 'the November order is outside the 14-day series');
});

test('an empty or unreadable order list gives zeros, not errors', () => {
  const insights = computeStoreInsights([], now, 30);
  assert.equal(insights.placed, 0);
  assert.equal(insights.averageOrderValue, 0);
  assert.equal(insights.repeatCustomerPercent, 0);
  assert.equal(insights.couponPercent, 0);
  const broken = computeStoreInsights(
    [{ ...orders[0]!, createdAt: 'not a date' }],
    now,
    30,
  );
  assert.equal(broken.placed, 0);
});
