import assert from 'node:assert/strict';
import test from 'node:test';
import {
  couponRulesFromRow,
  describeCoupon,
  evaluateCoupon,
  parseCouponInput,
  type CouponContext,
  type CouponRules,
} from '../src/lib/coupons.ts';

const welcome: CouponRules = {
  code: 'WELCOME10',
  discountType: 'percent',
  discountValue: 10,
  minOrderAmount: 0,
  maxDiscount: 0,
  usageLimit: null,
  expiresAt: null,
  onePerPhone: false,
  firstOrderOnly: true,
  isActive: true,
};

const context: CouponContext = {
  subtotal: 1000,
  now: new Date('2027-01-05T00:00:00Z'),
  redemptions: 0,
  redemptionsFromPhone: 0,
};

test('a first-order code works for a phone number with no earlier order', () => {
  assert.deepEqual(evaluateCoupon(welcome, { ...context, previousOrders: 0 }), { ok: true, discountAmount: 100 });
  // Defaults: no previous orders counted, and a phone number is assumed to be given.
  assert.deepEqual(evaluateCoupon(welcome, context), { ok: true, discountAmount: 100 });
});

test('a first-order code is refused for a phone number that has ordered before', () => {
  assert.deepEqual(evaluateCoupon(welcome, { ...context, previousOrders: 1 }), {
    ok: false,
    reason: 'This coupon is only for your first order.',
  });
});

test('a first-order code asks for a phone number when none has been given yet', () => {
  assert.deepEqual(evaluateCoupon(welcome, { ...context, phoneKnown: false }), {
    ok: false,
    reason: 'Enter your 10-digit WhatsApp number to check this coupon.',
  });
});

test('a code that is not first-order-only ignores earlier orders', () => {
  const anyone = { ...welcome, firstOrderOnly: false };
  assert.deepEqual(evaluateCoupon(anyone, { ...context, previousOrders: 5, phoneKnown: false }), {
    ok: true,
    discountAmount: 100,
  });
});

test('the first-order rule is shown in the summary', () => {
  assert.equal(
    describeCoupon({ discountType: 'percent', discountValue: 10, maxDiscount: 0, minOrderAmount: 0, firstOrderOnly: true }),
    '10% off (first order only)',
  );
  assert.equal(
    describeCoupon({ discountType: 'flat', discountValue: 200, maxDiscount: 0, minOrderAmount: 999, firstOrderOnly: true }),
    '₹200 off on orders of ₹999 or more (first order only)',
  );
});

test('a stored row reads the first-order flag, and a missing flag counts as off', () => {
  const row = {
    code: 'WELCOME10',
    discountType: 'percent',
    discountValue: 10,
    minOrderAmount: 0,
    maxDiscount: 0,
    usageLimit: null,
    expiresAt: null,
    onePerPhone: false,
    isActive: true,
  };
  assert.equal(couponRulesFromRow({ ...row, firstOrderOnly: true }).firstOrderOnly, true);
  assert.equal(couponRulesFromRow(row).firstOrderOnly, false);
});

test('the admin form reads the first-order option, and it is off unless ticked', () => {
  const base = { code: 'WELCOME10', discountType: 'percent', discountValue: 10 };
  const on = parseCouponInput({ ...base, firstOrderOnly: true });
  assert.ok(on.ok);
  assert.equal(on.value.firstOrderOnly, true);

  const off = parseCouponInput(base);
  assert.ok(off.ok);
  assert.equal(off.value.firstOrderOnly, false);
});
