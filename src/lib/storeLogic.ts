export interface CouponLike {
  code: string;
  discountType: string;
  discountValue: number;
  minOrderAmount: number;
  maxDiscount: number;
  isActive: boolean;
  usageLimit?: number | null;
  usedCount?: number;
  expiresAt?: Date | string | null;
}

export function evaluateCouponDiscount(
  coupon: CouponLike,
  subtotal: number,
  now: Date = new Date(),
): { valid: true; discountAmount: number } | { valid: false; error: string } {
  if (!coupon.isActive) {
    return { valid: false, error: 'This coupon code is inactive.' };
  }
  if (coupon.expiresAt) {
    const expiry = typeof coupon.expiresAt === 'string' ? new Date(coupon.expiresAt) : coupon.expiresAt;
    if (Number.isFinite(expiry.getTime()) && expiry.getTime() < now.getTime()) {
      return { valid: false, error: `Coupon ${coupon.code} has expired.` };
    }
  }
  if (
    typeof coupon.usageLimit === 'number' &&
    coupon.usageLimit > 0 &&
    (coupon.usedCount ?? 0) >= coupon.usageLimit
  ) {
    return { valid: false, error: `Coupon ${coupon.code} has reached its usage limit.` };
  }
  if (subtotal < coupon.minOrderAmount) {
    return {
      valid: false,
      error: `Minimum order of ₹${coupon.minOrderAmount} required for ${coupon.code}.`,
    };
  }
  const rawDiscount =
    coupon.discountType === 'percent'
      ? Math.round((subtotal * coupon.discountValue) / 100)
      : coupon.discountValue;
  const discountAmount = Math.max(0, Math.min(rawDiscount, coupon.maxDiscount, subtotal));
  return { valid: true, discountAmount };
}

export function calculateOrderTotals(params: {
  subtotal: number;
  discountAmount: number;
  freeDeliveryThreshold: number;
  standardDeliveryCharge: number;
}) {
  const safeSubtotal = Math.max(0, Math.round(params.subtotal));
  const safeDiscount = Math.max(0, Math.min(Math.round(params.discountAmount), safeSubtotal));
  const afterDiscount = safeSubtotal - safeDiscount;
  const deliveryCharge =
    params.freeDeliveryThreshold > 0 && afterDiscount >= params.freeDeliveryThreshold
      ? 0
      : Math.max(0, Math.round(params.standardDeliveryCharge));
  return {
    subtotal: safeSubtotal,
    discountAmount: safeDiscount,
    afterDiscount,
    deliveryCharge,
    totalAmount: afterDiscount + deliveryCharge,
  };
}

export interface PincodeEstimate {
  serviceable: boolean;
  region: string;
  estimatedDays: string;
  estimatedDateRange: string;
}

export interface DeliveryEstimateSettings {
  storeState?: string;
  sameStateDeliveryDays?: string;
  otherStateDeliveryDays?: string;
}

const PIN_PREFIX_STATES: Record<string, string[]> = {
  gujarat: ['36', '37', '38', '39'],
  maharashtra: ['40', '41', '42', '43', '44'],
  delhi: ['11'],
  rajasthan: ['30', '31', '32', '33', '34'],
  karnataka: ['56', '57', '58', '59'],
  telangana: ['50'],
  tamilnadu: ['60', '61', '62', '63', '64'],
  westbengal: ['70', '71', '72', '73', '74'],
  uttarpradesh: ['20', '21', '22', '23', '24', '25', '26', '27', '28'],
};

function parseDayRange(rangeStr: string | undefined, fallbackMin: number, fallbackMax: number): [number, number] {
  if (!rangeStr) return [fallbackMin, fallbackMax];
  const nums = rangeStr.match(/\d+/g)?.map(Number).filter((n) => n >= 1 && n <= 30) ?? [];
  if (nums.length >= 2) {
    return [Math.min(nums[0], nums[1]), Math.max(nums[0], nums[1])];
  }
  if (nums.length === 1) return [nums[0], nums[0] + 2];
  return [fallbackMin, fallbackMax];
}

export function estimateDeliveryByPincode(
  rawPincode: string,
  now: Date = new Date(),
  settings?: DeliveryEstimateSettings,
): PincodeEstimate | null {
  const pin = rawPincode.replace(/\D/g, '');
  if (!/^\d{6}$/.test(pin) || pin.startsWith('0')) {
    return null;
  }

  const prefix2 = pin.slice(0, 2);
  const storeStateKey = (settings?.storeState || 'Gujarat').toLowerCase().replace(/[^a-z]/g, '');
  const matchedPrefixes = PIN_PREFIX_STATES[storeStateKey];
  const isSameState = matchedPrefixes ? matchedPrefixes.includes(prefix2) : false;

  const [sameMin, sameMax] = parseDayRange(settings?.sameStateDeliveryDays, 2, 4);
  const [otherMin, otherMax] = parseDayRange(settings?.otherStateDeliveryDays, 4, 7);

  const minDays = isSameState ? sameMin : otherMin;
  const maxDays = isSameState ? sameMax : otherMax;

  const formatDate = (offset: number) => {
    const d = new Date(now);
    d.setDate(d.getDate() + offset);
    return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
  };

  return {
    serviceable: true,
    region: isSameState
      ? `${settings?.storeState || 'Home state'} (local dispatch)`
      : 'Rest of India (standard courier)',
    estimatedDays: `${minDays}–${maxDays} business days`,
    estimatedDateRange: `${formatDate(minDays)} – ${formatDate(maxDays)}`,
  };
}

export function calculateInclusiveGst(totalAmount: number, gstRatePercent: number) {
  const rate = Math.max(0, gstRatePercent) / 100;
  const taxableValue = totalAmount / (1 + rate);
  const gstAmount = totalAmount - taxableValue;
  return {
    taxableValue: Number(taxableValue.toFixed(2)),
    gstAmount: Number(gstAmount.toFixed(2)),
    cgst: Number((gstAmount / 2).toFixed(2)),
    sgst: Number((gstAmount / 2).toFixed(2)),
  };
}
