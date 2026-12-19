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

const FAST_PREFIXES = ['11', '38', '39', '40', '41', '50', '56', '60', '70']; // Delhi, Gujarat, Mumbai/Pune, Hyd, Blr, Chennai, Kolkata

export function estimateDeliveryByPincode(rawPincode: string, now: Date = new Date()): PincodeEstimate | null {
  const pin = rawPincode.replace(/\D/g, '');
  if (!/^\d{6}$/.test(pin) || pin.startsWith('0')) {
    return null;
  }
  const isFast = FAST_PREFIXES.some((prefix) => pin.startsWith(prefix));
  const minDays = isFast ? 2 : 4;
  const maxDays = isFast ? 4 : 7;

  const formatDate = (offset: number) => {
    const d = new Date(now);
    d.setDate(d.getDate() + offset);
    return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
  };

  return {
    serviceable: true,
    region: isFast ? 'Metro / Express Hub' : 'Pan-India Standard Courier',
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
