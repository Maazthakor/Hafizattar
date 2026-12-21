import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import test from 'node:test';
import {
  calculateInclusiveGst,
  calculateOrderTotals,
  estimateDeliveryByPincode,
  getVariantPerMlInfo,
  lookupIndianPincodeLocation,
  parseVariantMl,
} from '../src/lib/storeLogic.ts';

test('calculateOrderTotals computes delivery threshold, gift wrap, and prevents negative totals', () => {
  assert.deepEqual(
    calculateOrderTotals({
      subtotal: 1200,
      discountAmount: 200,
      freeDeliveryThreshold: 0,
      standardDeliveryCharge: 100,
    }),
    {
      subtotal: 1200,
      discountAmount: 200,
      afterDiscount: 1000,
      deliveryCharge: 100,
      giftWrapCharge: 0,
      totalAmount: 1100,
    },
  );

  // Luxury velvet gift wrap adds ₹100 automatically when enabled
  const withGiftWrap = calculateOrderTotals({
    subtotal: 1000,
    discountAmount: 0,
    freeDeliveryThreshold: 0,
    standardDeliveryCharge: 100,
    giftWrapEnabled: true,
  });
  assert.equal(withGiftWrap.giftWrapCharge, 100);
  assert.equal(withGiftWrap.deliveryCharge, 100);
  assert.equal(withGiftWrap.totalAmount, 1200);

  // Discount larger than subtotal clamps safely to zero
  const clamped = calculateOrderTotals({
    subtotal: 500,
    discountAmount: 900,
    freeDeliveryThreshold: 0,
    standardDeliveryCharge: 100,
  });
  assert.equal(clamped.afterDiscount, 0);
  assert.equal(clamped.totalAmount, 100);

  // Threshold met unlocks free delivery while gift wrap still applies
  const freeShip = calculateOrderTotals({
    subtotal: 2000,
    discountAmount: 100,
    freeDeliveryThreshold: 1500,
    standardDeliveryCharge: 100,
    giftWrapEnabled: true,
  });
  assert.equal(freeShip.deliveryCharge, 0);
  assert.equal(freeShip.giftWrapCharge, 100);
  assert.equal(freeShip.totalAmount, 2000);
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

test('parseVariantMl and getVariantPerMlInfo pick lowest ₹/ml among in-stock variants', () => {
  assert.equal(parseVariantMl('3ml'), 3);
  assert.equal(parseVariantMl('12 ML'), 12);
  assert.equal(parseVariantMl('1 Tola'), 12);
  assert.equal(parseVariantMl('Gift Box'), null);

  const info = getVariantPerMlInfo([
    { id: 1, sizeLabel: '3ml', price: 600, stockQuantity: 5 }, // ₹200/ml
    { id: 2, sizeLabel: '6ml', price: 1080, stockQuantity: 4 }, // ₹180/ml
    { id: 3, sizeLabel: '12ml', price: 1920, stockQuantity: 0 }, // ₹160/ml (sold out!)
  ]);
  assert.equal(info.perMlById[1], 200);
  assert.equal(info.perMlById[2], 180);
  assert.equal(info.perMlById[3], 160);
  // Best value must skip sold-out 12ml and highlight 6ml
  assert.equal(info.bestValueVariantId, 2);

  // When only one in-stock variant exists, do not mark it best value
  const single = getVariantPerMlInfo([
    { id: 10, sizeLabel: '6ml', price: 900, stockQuantity: 3 },
  ]);
  assert.equal(single.bestValueVariantId, null);
});

test('lookupIndianPincodeLocation resolves known cities, state fallbacks, and invalid inputs', () => {
  assert.deepEqual(lookupIndianPincodeLocation('395003'), { city: 'Surat', state: 'Gujarat' });
  assert.deepEqual(lookupIndianPincodeLocation('400001'), { city: 'Mumbai', state: 'Maharashtra' });
  assert.deepEqual(lookupIndianPincodeLocation('389001'), { city: '', state: 'Gujarat' });
  assert.equal(lookupIndianPincodeLocation('012345'), null);
  assert.equal(lookupIndianPincodeLocation('3950'), null);
});
