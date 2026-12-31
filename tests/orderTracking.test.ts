import assert from 'node:assert/strict';
import test from 'node:test';
import {
  cleanShippingField,
  maskPhone,
  phoneMatchesOrder,
  toPublicTrackedOrder,
  trackingPhoneKey,
  type TrackableItem,
  type TrackableOrder,
} from '../src/lib/orderTracking.ts';

const order: TrackableOrder = {
  orderCode: 'AHP-123456',
  customerName: 'Test Customer',
  customerPhone: '+91 98765 43210',
  city: 'Pune',
  state: 'Maharashtra',
  pincode: '411001',
  subtotal: 1200,
  deliveryCharge: 80,
  discountAmount: 0,
  totalAmount: 1280,
  paymentMethod: 'UPI',
  paymentStatus: 'pending',
  orderStatus: 'Shipped',
  courierName: 'Test Courier',
  trackingNumber: 'TRK-998877',
  createdAt: new Date('2026-12-30T10:00:00.000Z'),
  updatedAt: new Date('2026-12-30T10:05:00.000Z'),
};

const items: TrackableItem[] = [
  { id: 7, productName: 'Royal Cambodian Oud', sizeLabel: '3ml', quantity: 1, unitPrice: 850, lineTotal: 850 },
];

test('trackingPhoneKey keeps the last 10 digits and rejects short numbers', () => {
  assert.equal(trackingPhoneKey('+91 98765 43210'), '9876543210');
  assert.equal(trackingPhoneKey('09876543210'), '9876543210');
  assert.equal(trackingPhoneKey('12345'), '');
});

test('phoneMatchesOrder compares the last 10 digits only', () => {
  assert.equal(phoneMatchesOrder('+91 98765 43210', '9876543210'), true);
  assert.equal(phoneMatchesOrder('+91 98765 43210', '09876543210'), true);
  assert.equal(phoneMatchesOrder('+91 98765 43210', '1234567890'), false);
  assert.equal(phoneMatchesOrder('12345', '12345'), false);
  assert.equal(phoneMatchesOrder('+91 98765 43210', ''), false);
});

test('maskPhone shows only the last four digits', () => {
  assert.equal(maskPhone('+91 98765 43210'), '••••••3210');
  assert.equal(maskPhone('12'), '••••');
});

test('cleanShippingField trims, drops control characters and caps the length', () => {
  assert.equal(cleanShippingField('  Test Courier  ', 60), 'Test Courier');
  assert.equal(cleanShippingField('AB\n12\t34\u0007', 60), 'AB 12 34');
  assert.equal(cleanShippingField('ABCDEFGH', 5), 'ABCDE');
  assert.equal(cleanShippingField('AB CDEFG', 3), 'AB');
  assert.equal(cleanShippingField(12345, 60), '12345');
  assert.equal(cleanShippingField(undefined, 60), '');
  assert.equal(cleanShippingField({ evil: true }, 60), '');
});

test('the tracking response carries only the fields the page needs', () => {
  // Internal fields are present on the database row; none of them may reach the customer.
  const row = {
    ...order,
    orderNotes: '[PAID AFTER CANCELLATION: refund, or reopen the order to fulfil it]',
    upiReference: 'UTR20261230',
    couponCode: 'WELCOME',
    customerId: 42,
    id: 99,
  };
  const result = toPublicTrackedOrder(row, items);

  const expectedKeys = [
    'orderCode',
    'customerName',
    'customerPhone',
    'deliveryAddress',
    'subtotal',
    'deliveryCharge',
    'discountAmount',
    'totalAmount',
    'paymentMethod',
    'paymentStatus',
    'orderStatus',
    'courierName',
    'trackingNumber',
    'createdAt',
    'updatedAt',
    'items',
  ];
  assert.deepEqual(Object.keys(result).sort(), [...expectedKeys].sort());
  assert.equal(result.customerPhone, '••••••3210');
  assert.equal(result.deliveryAddress, 'Pune, Maharashtra - 411001');
  assert.equal(result.courierName, 'Test Courier');
  assert.equal(result.trackingNumber, 'TRK-998877');
  assert.equal(result.createdAt, '2026-12-30T10:00:00.000Z');
  assert.deepEqual(result.items, [
    { id: 7, productName: 'Royal Cambodian Oud', sizeLabel: '3ml', quantity: 1, unitPrice: 850, lineTotal: 850 },
  ]);
});
