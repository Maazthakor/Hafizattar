import assert from 'node:assert/strict';
import test from 'node:test';
import {
  countCustomersBySegment,
  customersToCsv,
  filterCustomers,
  LAPSED_AFTER_DAYS,
  summarizeCustomers,
  thankYouMessage,
  VIP_ORDER_COUNT,
  VIP_SPEND_INR,
  whatsAppNumberFor,
  winBackMessage,
  type CustomerOrderInput,
} from '../src/lib/customers.ts';

// Every order time is midnight UTC, so the day counts below are whole days.
const now = new Date('2027-04-01T00:00:00Z');

const orders: CustomerOrderInput[] = [
  {
    customerName: 'Asif Ali',
    customerPhone: '9876543210',
    city: 'Mumbai',
    createdAt: '2027-01-10T00:00:00Z',
    totalAmount: 1000,
    orderStatus: 'Delivered',
  },
  {
    customerName: 'Asif A.',
    customerPhone: '+91 98765 43210',
    city: 'Mumbai',
    createdAt: '2027-02-10T00:00:00Z',
    totalAmount: 2000,
    orderStatus: 'Delivered',
  },
  {
    customerName: 'Asif Ali',
    customerPhone: '9876543210',
    city: 'Pune',
    createdAt: '2027-03-01T00:00:00Z',
    totalAmount: 500,
    orderStatus: 'Cancelled',
  },
  {
    customerName: 'Fatima',
    customerPhone: '9000011122',
    city: 'Surat',
    createdAt: '2026-12-01T00:00:00Z',
    totalAmount: 16000,
    orderStatus: 'Delivered',
  },
  {
    customerName: '',
    customerPhone: '8123456780',
    city: 'Delhi',
    createdAt: '2027-03-20T00:00:00Z',
    totalAmount: 300,
    orderStatus: 'Pending',
  },
  {
    customerName: 'No Phone',
    customerPhone: '',
    city: 'Goa',
    createdAt: '2027-03-21T00:00:00Z',
    totalAmount: 700,
    orderStatus: 'Confirmed',
  },
  {
    customerName: 'Fatima',
    customerPhone: '9000011122',
    city: 'Surat',
    createdAt: '2027-03-25T00:00:00Z',
    totalAmount: 400,
    orderStatus: 'Confirmed',
  },
];

const customers = summarizeCustomers(orders, now);

test('customers are grouped by phone, skipping cancelled orders and orders without a phone number', () => {
  assert.equal(customers.length, 3);
  assert.deepEqual(
    customers.map((customer) => customer.name),
    ['Fatima', 'Asif A.', ''],
  );
});

test('a repeat buyer keeps the latest name, phone and city, and the totals leave out cancelled orders', () => {
  const asif = customers.find((customer) => customer.key === '9876543210');
  assert.ok(asif);
  assert.equal(asif.orderCount, 2);
  assert.equal(asif.totalSpent, 3000);
  assert.equal(asif.name, 'Asif A.');
  assert.equal(asif.phone, '+91 98765 43210');
  assert.equal(asif.city, 'Mumbai');
  assert.equal(asif.firstOrderAt, '2027-01-10T00:00:00Z');
  assert.equal(asif.lastOrderAt, '2027-02-10T00:00:00Z');
  assert.equal(asif.daysSinceLastOrder, 50);
  assert.equal(asif.isRepeat, true);
  assert.equal(asif.isVip, false);
  assert.equal(asif.isLapsed, false);
});

test('a high spender is a VIP even with two orders, and counts as active', () => {
  const fatima = customers[0];
  assert.equal(fatima.orderCount, 2);
  assert.equal(fatima.totalSpent, 16400);
  assert.equal(fatima.isRepeat, true);
  assert.equal(fatima.isVip, true);
  assert.equal(fatima.daysSinceLastOrder, 7);
  assert.equal(fatima.isLapsed, false);
});

test('a single order with no name is a first-time customer shown without a name', () => {
  const guest = customers[2];
  assert.equal(guest.name, '');
  assert.equal(guest.orderCount, 1);
  assert.equal(guest.isRepeat, false);
  assert.equal(guest.isVip, false);
  assert.equal(guest.daysSinceLastOrder, 12);
});

test('three orders make a VIP, even when the total is small', () => {
  assert.equal(VIP_ORDER_COUNT, 3);
  assert.equal(VIP_SPEND_INR, 15000);
  const frequent = summarizeCustomers(
    [1, 2, 3].map((day) => ({
      customerName: 'Rahul',
      customerPhone: '9123456789',
      city: 'Pune',
      createdAt: `2027-01-0${day}T00:00:00Z`,
      totalAmount: 100,
      orderStatus: 'Delivered',
    })),
    now,
  );
  assert.equal(frequent[0].isVip, true);
  assert.equal(frequent[0].totalSpent, 300);
});

test('a customer who has not ordered for 90 days is lapsed', () => {
  assert.equal(LAPSED_AFTER_DAYS, 90);
  const lapsed = summarizeCustomers(
    [
      {
        customerName: 'Fatima',
        customerPhone: '9000011122',
        city: 'Surat',
        createdAt: '2026-12-01T00:00:00Z',
        totalAmount: 500,
        orderStatus: 'Delivered',
      },
    ],
    now,
  );
  assert.equal(lapsed[0].daysSinceLastOrder, 121);
  assert.equal(lapsed[0].isLapsed, true);
});

test('a phone number that only has cancelled orders is not a customer yet', () => {
  const onlyCancelled = summarizeCustomers(
    [
      {
        customerName: 'Ghost',
        customerPhone: '7000000001',
        city: 'Agra',
        createdAt: '2027-03-01T00:00:00Z',
        totalAmount: 900,
        orderStatus: 'Cancelled',
      },
    ],
    now,
  );
  assert.deepEqual(onlyCancelled, []);
});

test('the search finds customers by name, city and phone in any common form', () => {
  assert.deepEqual(
    filterCustomers(customers, 'fatima', 'all').map((customer) => customer.name),
    ['Fatima'],
  );
  assert.deepEqual(
    filterCustomers(customers, 'surat', 'all').map((customer) => customer.name),
    ['Fatima'],
  );
  assert.deepEqual(
    filterCustomers(customers, '+91 98765 43210', 'all').map((customer) => customer.name),
    ['Asif A.'],
  );
  assert.deepEqual(
    filterCustomers(customers, '98765', 'all').map((customer) => customer.name),
    ['Asif A.'],
  );
  // Three digits are too short to search phone numbers.
  assert.deepEqual(filterCustomers(customers, '987', 'all'), []);
});

test('segments narrow the list, and the search and segment apply together', () => {
  assert.deepEqual(
    filterCustomers(customers, '', 'vip').map((customer) => customer.name),
    ['Fatima'],
  );
  assert.deepEqual(
    filterCustomers(customers, '', 'repeat').map((customer) => customer.name),
    ['Fatima', 'Asif A.'],
  );
  assert.deepEqual(
    filterCustomers(customers, '', 'new').map((customer) => customer.name),
    [''],
  );
  assert.deepEqual(filterCustomers(customers, '', 'lapsed'), []);
  assert.deepEqual(filterCustomers(customers, 'fatima', 'new'), []);
});

test('segment counts include every segment, with zero where nobody is in it', () => {
  assert.deepEqual(countCustomersBySegment(customers), {
    all: 3,
    vip: 1,
    repeat: 2,
    new: 1,
    lapsed: 0,
  });
});

test('a WhatsApp number always has the country code when the phone is a mobile number', () => {
  assert.equal(whatsAppNumberFor('+91 98765 43210'), '919876543210');
  assert.equal(whatsAppNumberFor('9876543210'), '919876543210');
  assert.equal(whatsAppNumberFor('98765'), '98765');
});

test('the message drafts greet by first name, and fall back to "there" when no name is known', () => {
  const winBack = winBackMessage('Asif A.', 'Al-Hafiz Perfume');
  assert.ok(winBack.startsWith('Assalamu Alaikum Asif, '));
  assert.ok(winBack.includes('Al-Hafiz Perfume'));
  assert.ok(winBackMessage('', 'Al-Hafiz Perfume').startsWith('Assalamu Alaikum there,'));

  const thanks = thankYouMessage('Fatima', 'Al-Hafiz Perfume');
  assert.ok(thanks.startsWith('Assalamu Alaikum Fatima, thank you for ordering from Al-Hafiz Perfume'));
});

test('the CSV has a header and one row per customer, in list order', () => {
  const lines = customersToCsv(customers).trim().split('\r\n');
  assert.equal(lines[0], 'Name,WhatsApp number,City,Orders,Total spent (INR),First order,Last order,VIP,Repeat,Lapsed');
  assert.equal(lines[1], 'Fatima,919000011122,Surat,2,16400,2026-12-01,2027-03-25,yes,yes,no');
  assert.equal(lines[2], 'Asif A.,919876543210,Mumbai,2,3000,2027-01-10,2027-02-10,no,yes,no');
  assert.equal(lines[3], ',918123456780,Delhi,1,300,2027-03-20,2027-03-20,no,no,no');
  assert.equal(lines.length, 4);
});

test('a name that could run as a spreadsheet formula is escaped in the CSV', () => {
  const risky = summarizeCustomers(
    [
      {
        customerName: '=cmd',
        customerPhone: '9111111111',
        city: 'Kochi',
        createdAt: '2027-03-01T00:00:00Z',
        totalAmount: 100,
        orderStatus: 'Delivered',
      },
    ],
    now,
  );
  const row = customersToCsv(risky).trim().split('\r\n')[1];
  assert.ok(row.startsWith("'=cmd,"), row);
});
