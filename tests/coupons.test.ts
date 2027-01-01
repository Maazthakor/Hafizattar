import assert from 'node:assert/strict';
import test from 'node:test';
import {
  COUPON_CODE_PATTERN,
  couponDiscount,
  couponRulesFromRow,
  describeCoupon,
  endOfIstDay,
  evaluateCoupon,
  istDateText,
  normalizeCouponCode,
  parseCouponInput,
  type CouponContext,
  type CouponRules,
} from '../src/lib/coupons.ts';

const welcome: CouponRules = {
  code: 'WELCOME10',
  discountType: 'percent',
  discountValue: 10,
  minOrderAmount: 500,
  maxDiscount: 200,
  usageLimit: null,
  expiresAt: null,
  onePerPhone: false,
  isActive: true,
};

const now = new Date('2027-01-10T00:00:00Z');

const context = (overrides: Partial<CouponContext> = {}): CouponContext => ({
  subtotal: 1200,
  now,
  redemptions: 0,
  redemptionsFromPhone: 0,
  ...overrides,
});

test('codes are trimmed and upper-cased, and only valid shapes are accepted', () => {
  assert.equal(normalizeCouponCode('  summer10 '), 'SUMMER10');
  assert.equal(normalizeCouponCode(null), '');
  assert.equal(COUPON_CODE_PATTERN.test('AB'), false);
  assert.equal(COUPON_CODE_PATTERN.test('ABC'), true);
  assert.equal(COUPON_CODE_PATTERN.test('AB C'), false);
  assert.equal(COUPON_CODE_PATTERN.test('SUMMER-10_X'), true);
  assert.equal(COUPON_CODE_PATTERN.test('-ABC'), false);
});

test('a percent discount rounds down and honours the cap', () => {
  assert.equal(couponDiscount({ discountType: 'percent', discountValue: 10, maxDiscount: 0 }, 1001), 100);
  assert.equal(couponDiscount({ discountType: 'percent', discountValue: 10, maxDiscount: 50 }, 1001), 50);
  assert.equal(couponDiscount({ discountType: 'percent', discountValue: 33, maxDiscount: 0 }, 999), 329);
  assert.equal(couponDiscount({ discountType: 'percent', discountValue: 0, maxDiscount: 0 }, 500), 0);
});

test('a flat discount never takes more than the subtotal', () => {
  assert.equal(couponDiscount({ discountType: 'flat', discountValue: 300, maxDiscount: 0 }, 200), 200);
  assert.equal(couponDiscount({ discountType: 'flat', discountValue: 100, maxDiscount: 0 }, -5), 0);
  assert.equal(couponDiscount({ discountType: 'flat', discountValue: 100, maxDiscount: 0 }, 900), 100);
});

test('an unknown or switched-off code gets the same message', () => {
  const message = 'That coupon code is not valid.';
  assert.deepEqual(evaluateCoupon(null, context()), { ok: false, reason: message });
  assert.deepEqual(evaluateCoupon({ ...welcome, isActive: false }, context()), { ok: false, reason: message });
});

test('an expired coupon is refused, including on the moment it expires', () => {
  const expired = { ...welcome, expiresAt: new Date('2027-01-09T18:29:59Z') };
  assert.deepEqual(evaluateCoupon(expired, context()), { ok: false, reason: 'This coupon has expired.' });
  const endsNow = { ...welcome, expiresAt: now };
  assert.deepEqual(evaluateCoupon(endsNow, context()), { ok: false, reason: 'This coupon has expired.' });
});

test('a usage limit stops the code once it is reached', () => {
  const limited = { ...welcome, usageLimit: 5 };
  assert.deepEqual(evaluateCoupon(limited, context({ redemptions: 5 })), {
    ok: false,
    reason: 'This coupon has been fully used.',
  });
  assert.deepEqual(evaluateCoupon(limited, context({ redemptions: 4 })), { ok: true, discountAmount: 120 });
});

test('one-per-phone coupons are refused for a phone that has used them', () => {
  const onePerPhone = { ...welcome, onePerPhone: true };
  assert.deepEqual(evaluateCoupon(onePerPhone, context({ redemptionsFromPhone: 1 })), {
    ok: false,
    reason: 'This coupon can be used only once per phone number.',
  });
  assert.deepEqual(evaluateCoupon(onePerPhone, context({ redemptionsFromPhone: 0 })), {
    ok: true,
    discountAmount: 120,
  });
});

test('a minimum order is explained with the rupees still needed', () => {
  const result = evaluateCoupon(welcome, context({ subtotal: 300 }));
  assert.equal(result.ok, false);
  assert.ok(!result.ok && result.reason.includes('Add ₹200 more'), JSON.stringify(result));
});

test('a valid coupon returns the capped discount', () => {
  // 10% of 1200 is 120, which is under the 200 cap.
  assert.deepEqual(evaluateCoupon(welcome, context()), { ok: true, discountAmount: 120 });
  // 10% of 2500 is 250, which the 200 cap reduces.
  assert.deepEqual(evaluateCoupon(welcome, context({ subtotal: 2500 })), { ok: true, discountAmount: 200 });
});

test('a coupon that gives nothing on this order is refused', () => {
  const tiny = { ...welcome, minOrderAmount: 0 };
  assert.deepEqual(evaluateCoupon(tiny, context({ subtotal: 5 })), {
    ok: false,
    reason: 'This coupon gives no discount on this order.',
  });
});

test('expiry dates use the end of that day in India, and reject dates that do not exist', () => {
  const end = endOfIstDay('2027-03-31');
  assert.ok(end instanceof Date);
  assert.equal(istDateText(end), '2027-03-31');
  assert.equal(endOfIstDay('2027-02-29'), null);
  assert.ok(endOfIstDay('2028-02-29') instanceof Date);
  assert.equal(endOfIstDay('31-03-2027'), null);
});

test('the admin form is parsed into a clean coupon', () => {
  const parsed = parseCouponInput({
    code: ' welcome10 ',
    description: 'x'.repeat(150),
    discountType: 'percent',
    discountValue: '10',
    minOrderAmount: 500,
    maxDiscount: 200,
    usageLimit: '',
    expiresOn: '2027-03-31',
    onePerPhone: true,
  });
  assert.equal(parsed.ok, true);
  if (!parsed.ok) return;
  assert.equal(parsed.value.code, 'WELCOME10');
  assert.equal(parsed.value.discountValue, 10);
  assert.equal(parsed.value.usageLimit, null);
  assert.equal(parsed.value.description.length, 120);
  assert.equal(parsed.value.onePerPhone, true);
  assert.equal(parsed.value.isActive, true);
  assert.equal(parsed.value.expiresAt?.getTime(), endOfIstDay('2027-03-31')?.getTime());
});

test('bad admin input is refused with a clear message', () => {
  const base = { code: 'SAVE20', discountType: 'percent', discountValue: 20, minOrderAmount: 0, maxDiscount: 0 };
  const cases: Array<[Record<string, unknown>, string]> = [
    [{ ...base, code: 'AB' }, 'The code must be'],
    [{ ...base, discountType: 'bogus' }, 'Choose a percent'],
    [{ ...base, discountValue: 150 }, 'cannot be more than 100'],
    [{ ...base, discountValue: '0' }, 'at least 1'],
    [{ ...base, usageLimit: '0' }, 'usage limit'],
    [{ ...base, expiresOn: '2027-02-31' }, 'real date'],
    [{ ...base, minOrderAmount: -5 }, 'minimum order'],
    [{ ...base, discountType: 'flat', discountValue: 200000 }, 'cannot be more than'],
  ];
  for (const [body, expected] of cases) {
    const result = parseCouponInput(body);
    assert.equal(result.ok, false, JSON.stringify(body));
    assert.ok(!result.ok && result.error.includes(expected), `${expected} :: ${!result.ok ? result.error : ''}`);
  }
});

test('a coupon row maps to rules, and an unknown discount type is treated as a percentage', () => {
  const row = {
    code: 'FLAT100',
    discountType: 'flat',
    discountValue: 100,
    minOrderAmount: 0,
    maxDiscount: 0,
    usageLimit: 3,
    expiresAt: null,
    onePerPhone: true,
    isActive: true,
  };
  assert.deepEqual(couponRulesFromRow(row), { ...row, discountType: 'flat', firstOrderOnly: false });
  assert.equal(couponRulesFromRow({ ...row, discountType: 'weird' }).discountType, 'percent');
});

test('a coupon is described in plain words for the admin list and the share text', () => {
  assert.equal(
    describeCoupon({ discountType: 'percent', discountValue: 10, maxDiscount: 200, minOrderAmount: 500 }),
    '10% off, up to ₹200 on orders of ₹500 or more',
  );
  assert.equal(describeCoupon({ discountType: 'percent', discountValue: 5, maxDiscount: 0, minOrderAmount: 0 }), '5% off');
  assert.equal(describeCoupon({ discountType: 'flat', discountValue: 150, maxDiscount: 0, minOrderAmount: 0 }), '₹150 off');
});
