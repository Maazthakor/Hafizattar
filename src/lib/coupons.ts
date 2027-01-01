// Discount codes. These rules are pure, so they can be tested without a database. The server runs
// them inside the order transaction, with the coupon row locked, so two orders cannot both take the
// last use of a limited code.

export type DiscountKind = 'percent' | 'flat';

/** The fields a coupon is judged by. */
export interface CouponRules {
  code: string;
  discountType: DiscountKind;
  discountValue: number;
  minOrderAmount: number;
  /** Largest discount in rupees. 0 means there is no cap. */
  maxDiscount: number;
  /** How many placed, not cancelled, orders may use the code. null means no limit. */
  usageLimit: number | null;
  expiresAt: Date | null;
  onePerPhone: boolean;
  /** Only for a customer's first order: a phone number with an earlier, not cancelled, order cannot use it. */
  firstOrderOnly?: boolean;
  isActive: boolean;
}

/** What the server knows about the order when it checks a code. */
export interface CouponContext {
  /** Subtotal of the items in rupees, priced from the database. */
  subtotal: number;
  now: Date;
  /** Placed, not cancelled, orders that used this code. */
  redemptions: number;
  /** The same count, for orders from this phone number. */
  redemptionsFromPhone: number;
  /** Placed, not cancelled, orders from this phone number. Defaults to 0. */
  previousOrders?: number;
  /** False when no 10-digit phone number has been given yet. Defaults to true. */
  phoneKnown?: boolean;
}

export type CouponDecision = { ok: true; discountAmount: number } | { ok: false; reason: string };

/** 3 to 32 capital letters or digits, with - or _ allowed after the first character. */
export const COUPON_CODE_PATTERN = /^[A-Z0-9][A-Z0-9_-]{2,31}$/;

/** India Standard Time is UTC+5:30, which is 330 minutes. */
const IST_OFFSET_MINUTES = 330;

type ParseResult<T> = { ok: true; value: T } | { ok: false; error: string };

/** Trims and upper-cases a code typed by a customer or an admin. Returns '' when nothing is given. */
export function normalizeCouponCode(raw: unknown): string {
  return String(raw ?? '').trim().toUpperCase();
}

/** The discount in whole rupees for a subtotal. It is never more than the subtotal, and it honours the cap. */
export function couponDiscount(
  rules: Pick<CouponRules, 'discountType' | 'discountValue' | 'maxDiscount'>,
  subtotal: number,
): number {
  const base = Math.max(0, Math.round(subtotal));
  const value = Math.max(0, Math.round(rules.discountValue));
  let amount = rules.discountType === 'percent' ? Math.floor((base * value) / 100) : value;
  if (rules.maxDiscount > 0) amount = Math.min(amount, rules.maxDiscount);
  return Math.max(0, Math.min(amount, base));
}

/**
 * Decides whether a coupon can be used on an order, and how much it takes off.
 * An unknown code and an inactive code get the same message, so codes cannot be guessed one by one.
 */
export function evaluateCoupon(rules: CouponRules | null, ctx: CouponContext): CouponDecision {
  if (!rules || !rules.isActive) {
    return { ok: false, reason: 'That coupon code is not valid.' };
  }
  if (rules.expiresAt && rules.expiresAt.getTime() <= ctx.now.getTime()) {
    return { ok: false, reason: 'This coupon has expired.' };
  }
  if (rules.usageLimit !== null && ctx.redemptions >= rules.usageLimit) {
    return { ok: false, reason: 'This coupon has been fully used.' };
  }
  if (rules.firstOrderOnly) {
    if (ctx.phoneKnown === false) {
      return { ok: false, reason: 'Enter your 10-digit WhatsApp number to check this coupon.' };
    }
    if ((ctx.previousOrders ?? 0) > 0) {
      return { ok: false, reason: 'This coupon is only for your first order.' };
    }
  }
  if (rules.onePerPhone && ctx.redemptionsFromPhone > 0) {
    return { ok: false, reason: 'This coupon can be used only once per phone number.' };
  }
  const subtotal = Math.round(ctx.subtotal);
  if (subtotal < rules.minOrderAmount) {
    const more = rules.minOrderAmount - subtotal;
    return {
      ok: false,
      reason: `Add ₹${more} more to use this coupon. The minimum order is ₹${rules.minOrderAmount}.`,
    };
  }
  const discountAmount = couponDiscount(rules, subtotal);
  if (discountAmount <= 0) {
    return { ok: false, reason: 'This coupon gives no discount on this order.' };
  }
  return { ok: true, discountAmount };
}

/** The end of a calendar day in India (23:59:59 IST) for a YYYY-MM-DD string, or null if it is not a real date. */
export function endOfIstDay(dateText: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateText.trim());
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const utc = Date.UTC(year, month - 1, day, 23, 59, 59);
  const check = new Date(utc);
  // Reject dates that roll over, such as 2027-02-31.
  if (check.getUTCFullYear() !== year || check.getUTCMonth() !== month - 1 || check.getUTCDate() !== day) {
    return null;
  }
  return new Date(utc - IST_OFFSET_MINUTES * 60_000);
}

/** The India calendar date (YYYY-MM-DD) of an instant, for showing an expiry date in the admin. */
export function istDateText(instant: Date): string {
  return new Date(instant.getTime() + IST_OFFSET_MINUTES * 60_000).toISOString().slice(0, 10);
}

/** The rules for a row of the coupons table. Any discount type other than 'flat' is treated as a percentage. */
export function couponRulesFromRow(row: {
  code: string;
  discountType: string;
  discountValue: number;
  minOrderAmount: number;
  maxDiscount: number;
  usageLimit: number | null;
  expiresAt: Date | null;
  onePerPhone: boolean;
  firstOrderOnly?: boolean;
  isActive: boolean;
}): CouponRules {
  return {
    code: row.code,
    discountType: row.discountType === 'flat' ? 'flat' : 'percent',
    discountValue: row.discountValue,
    minOrderAmount: row.minOrderAmount,
    maxDiscount: row.maxDiscount,
    usageLimit: row.usageLimit,
    expiresAt: row.expiresAt,
    onePerPhone: row.onePerPhone,
    firstOrderOnly: row.firstOrderOnly === true,
    isActive: row.isActive,
  };
}

/** A short plain-English summary of a coupon, for the admin list and the checkout. */
export function describeCoupon(
  rules: Pick<CouponRules, 'discountType' | 'discountValue' | 'maxDiscount' | 'minOrderAmount'> & {
    firstOrderOnly?: boolean;
  },
): string {
  const offer =
    rules.discountType === 'percent'
      ? `${rules.discountValue}% off${rules.maxDiscount > 0 ? `, up to ₹${rules.maxDiscount}` : ''}`
      : `₹${rules.discountValue} off`;
  const withMinimum = rules.minOrderAmount > 0 ? `${offer} on orders of ₹${rules.minOrderAmount} or more` : offer;
  return rules.firstOrderOnly === true ? `${withMinimum} (first order only)` : withMinimum;
}

/** A whole number from a number or a plain digit string. Anything else gives null. */
function wholeNumber(value: unknown): number | null {
  if (typeof value === 'number') return Number.isInteger(value) ? value : null;
  if (typeof value === 'string' && /^\d+$/.test(value.trim())) return Number(value.trim());
  return null;
}

export interface CouponInput {
  code: string;
  description: string;
  discountType: DiscountKind;
  discountValue: number;
  minOrderAmount: number;
  maxDiscount: number;
  usageLimit: number | null;
  expiresAt: Date | null;
  onePerPhone: boolean;
  firstOrderOnly: boolean;
  isActive: boolean;
}

/** Checks a coupon sent by the admin form. The code is only checked for shape here, not for uniqueness. */
export function parseCouponInput(body: unknown): ParseResult<CouponInput> {
  const raw = (body && typeof body === 'object' ? body : {}) as Record<string, unknown>;

  const code = normalizeCouponCode(raw.code);
  if (!COUPON_CODE_PATTERN.test(code)) {
    return { ok: false, error: 'The code must be 3 to 32 letters or numbers (A–Z, 0–9, - or _).' };
  }

  const discountType: DiscountKind | null =
    raw.discountType === 'percent' || raw.discountType === 'flat' ? raw.discountType : null;
  if (!discountType) {
    return { ok: false, error: 'Choose a percent or a flat discount.' };
  }

  const discountValue = wholeNumber(raw.discountValue);
  if (discountValue === null || discountValue < 1) {
    return { ok: false, error: 'The discount must be a whole number of at least 1.' };
  }
  if (discountType === 'percent' && discountValue > 100) {
    return { ok: false, error: 'A percent discount cannot be more than 100.' };
  }
  if (discountType === 'flat' && discountValue > 100000) {
    return { ok: false, error: 'A flat discount cannot be more than ₹1,00,000.' };
  }

  const minOrderAmount = wholeNumber(raw.minOrderAmount ?? 0);
  if (minOrderAmount === null || minOrderAmount < 0 || minOrderAmount > 500000) {
    return { ok: false, error: 'The minimum order must be a whole number from 0 to 5,00,000.' };
  }

  const maxDiscount = wholeNumber(raw.maxDiscount ?? 0);
  if (maxDiscount === null || maxDiscount < 0 || maxDiscount > 500000) {
    return { ok: false, error: 'The maximum discount must be a whole number from 0 to 5,00,000. Use 0 for no cap.' };
  }

  let usageLimit: number | null = null;
  const usageRaw = raw.usageLimit;
  if (usageRaw !== null && usageRaw !== undefined && String(usageRaw).trim() !== '') {
    const parsed = wholeNumber(usageRaw);
    if (parsed === null || parsed < 1 || parsed > 1000000) {
      return { ok: false, error: 'The usage limit must be a whole number of at least 1, or left blank for no limit.' };
    }
    usageLimit = parsed;
  }

  let expiresAt: Date | null = null;
  const expiresOn = String(raw.expiresOn ?? '').trim();
  if (expiresOn) {
    expiresAt = endOfIstDay(expiresOn);
    if (!expiresAt) {
      return { ok: false, error: 'The expiry date must be a real date in the form YYYY-MM-DD, or left blank.' };
    }
  }

  return {
    ok: true,
    value: {
      code,
      description: String(raw.description ?? '').trim().slice(0, 120),
      discountType,
      discountValue,
      minOrderAmount,
      maxDiscount,
      usageLimit,
      expiresAt,
      onePerPhone: raw.onePerPhone === true,
      firstOrderOnly: raw.firstOrderOnly === true,
      isActive: raw.isActive !== false,
    },
  };
}
