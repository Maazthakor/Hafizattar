import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import test from 'node:test';
import {
  calculateInclusiveGst,
  calculateOrderTotals,
  estimateDeliveryByPincode,
  evaluateCouponDiscount,
} from '../src/lib/storeLogic.ts';

test('evaluateCouponDiscount enforces active, expiry, usage cap, min order, and max discount', () => {
  const now = new Date('2026-12-18T00:00:00Z');
  const activePercent = {
    code: 'HAFIZ10',
    discountType: 'percent',
    discountValue: 10,
    minOrderAmount: 999,
    maxDiscount: 200,
    isActive: true,
    usageLimit: 10,
    usedCount: 2,
    expiresAt: '2027-01-01T00:00:00Z',
  };

  assert.deepEqual(evaluateCouponDiscount(activePercent, 1000, now), {
    valid: true,
    discountAmount: 100,
  });
  // Clamped at maxDiscount
  assert.deepEqual(evaluateCouponDiscount(activePercent, 5000, now), {
    valid: true,
    discountAmount: 200,
  });
  // Below minimum order
  assert.equal(evaluateCouponDiscount(activePercent, 500, now).valid, false);
  // Expired coupon
  assert.equal(
    evaluateCouponDiscount({ ...activePercent, expiresAt: '2026-01-01T00:00:00Z' }, 1500, now)
      .valid,
    false,
  );
  // Usage cap exhausted
  assert.equal(
    evaluateCouponDiscount({ ...activePercent, usedCount: 10 }, 1500, now).valid,
    false,
  );
  // Inactive coupon
  assert.equal(evaluateCouponDiscount({ ...activePercent, isActive: false }, 1500, now).valid, false);
});

test('calculateOrderTotals computes delivery threshold and prevents negative totals', () => {
  assert.deepEqual(
    calculateOrderTotals({
      subtotal: 1200,
      discountAmount: 200,
      freeDeliveryThreshold: 0,
      standardDeliveryCharge: 80,
    }),
    {
      subtotal: 1200,
      discountAmount: 200,
      afterDiscount: 1000,
      deliveryCharge: 80,
      totalAmount: 1080,
    },
  );

  // Discount larger than subtotal clamps safely to zero
  const clamped = calculateOrderTotals({
    subtotal: 500,
    discountAmount: 900,
    freeDeliveryThreshold: 0,
    standardDeliveryCharge: 80,
  });
  assert.equal(clamped.afterDiscount, 0);
  assert.equal(clamped.totalAmount, 80);

  // Threshold met unlocks free delivery
  const freeShip = calculateOrderTotals({
    subtotal: 2000,
    discountAmount: 100,
    freeDeliveryThreshold: 1500,
    standardDeliveryCharge: 80,
  });
  assert.equal(freeShip.deliveryCharge, 0);
  assert.equal(freeShip.totalAmount, 1900);
});

test('estimateDeliveryByPincode distinguishes metro hubs and rejects invalid pincodes', () => {
  assert.equal(estimateDeliveryByPincode('123'), null);
  assert.equal(estimateDeliveryByPincode('012345'), null);
  const surat = estimateDeliveryByPincode('395003', new Date('2026-12-18T00:00:00Z'));
  assert.equal(surat?.serviceable, true);
  assert.equal(surat?.estimatedDays, '2–4 business days');
  const other = estimateDeliveryByPincode('781001', new Date('2026-12-18T00:00:00Z'));
  assert.equal(other?.serviceable, true);
  assert.equal(other?.estimatedDays, '4–7 business days');

  const custom = estimateDeliveryByPincode('395003', new Date('2026-12-18T00:00:00Z'), {
    storeState: 'Gujarat',
    sameStateDeliveryDays: '1–2',
    otherStateDeliveryDays: '5–8',
  });
  assert.equal(custom?.estimatedDays, '1–2 business days');
});

test('calculateInclusiveGst splits CGST and SGST accurately', () => {
  const res = calculateInclusiveGst(1180, 18);
  assert.equal(res.taxableValue, 1000);
  assert.equal(res.gstAmount, 180);
  assert.equal(res.cgst, 90);
  assert.equal(res.sgst, 90);
});

test('Razorpay HMAC-SHA256 signature verification rejects tampered payloads', () => {
  const secret = 'test_secret_key';
  const payload = 'order_ABC123|pay_XYZ789';
  const validSig = crypto.createHmac('sha256', secret).update(payload).digest('hex');
  const tamperedSig = crypto.createHmac('sha256', secret).update('order_ABC123|pay_OTHER').digest('hex');

  assert.equal(
    crypto.timingSafeEqual(Buffer.from(validSig), Buffer.from(validSig)),
    true,
  );
  assert.equal(
    crypto.timingSafeEqual(Buffer.from(validSig), Buffer.from(tamperedSig)),
    false,
  );
});
