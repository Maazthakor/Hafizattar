// Rules for what the shopkeeper may enter for sizes, prices, stock and WhatsApp numbers.
// Pure functions: the server and the product editor both use them, so the editor shows the same
// message the server would send. Blank is an error, never a zero.

export const MAX_VARIANTS_PER_PRODUCT = 30;
export const MAX_PRICE_INR = 500_000;
export const MAX_STOCK_UNITS = 100_000;

export type ParseResult<T> = { ok: true; value: T } | { ok: false; error: string };

export interface VariantInput {
  sizeLabel: string;
  price: number;
  compareAtPrice: number | null;
  stockQuantity: number;
  /** The stock the shopkeeper saw when they opened the editor. Null for a size that is new. */
  seenStockQuantity: number | null;
}

function isBlank(value: unknown): boolean {
  return value === null || value === undefined || (typeof value === 'string' && value.trim() === '');
}

/**
 * The number in a form field, or NaN when the field is blank or not a number.
 * Unlike Number(), a blank field is not zero, so an empty price cannot quietly become 0 or 499.
 */
export function toFiniteNumber(value: unknown): number {
  if (isBlank(value) || typeof value === 'boolean') return Number.NaN;
  if (typeof value === 'number') return value;
  if (typeof value === 'string') return Number(value.trim());
  return Number.NaN;
}

/** The 10-digit mobile part of a phone number, so +91, 91 and a leading 0 all match the same customer. */
export function last10Digits(value: unknown): string {
  const digits = String(value ?? '').replace(/\D/g, '');
  return digits.length > 10 ? digits.slice(-10) : digits;
}

/**
 * The WhatsApp number as digits, with its country code. A bare 10-digit Indian mobile gets 91 added,
 * because a wa.me link without the country code opens the wrong chat (or none).
 */
export function normalizeWhatsappDigits(value: unknown): string {
  const digits = String(value ?? '').replace(/\D/g, '');
  if (digits.length === 10) return `91${digits}`;
  if (digits.length === 11 && digits.startsWith('0')) return `91${digits.slice(1)}`;
  return digits.slice(0, 15);
}

/** Stock is a whole number of bottles. A blank CSV cell uses the fallback; a typed 0 stays 0. */
export function parseStockCell(value: unknown, fallback: number): ParseResult<number> {
  if (isBlank(value)) return { ok: true, value: fallback };
  const n = toFiniteNumber(value);
  if (!Number.isInteger(n) || n < 0 || n > MAX_STOCK_UNITS) {
    return { ok: false, error: `"${String(value).trim()}" is not a stock count. Use a whole number, 0 or more.` };
  }
  return { ok: true, value: n };
}

/** A selling price in whole rupees, from ₹1 up to MAX_PRICE_INR. */
export function parsePriceCell(value: unknown): ParseResult<number> {
  const n = toFiniteNumber(value);
  if (!Number.isInteger(n) || n < 1 || n > MAX_PRICE_INR) {
    return { ok: false, error: `"${String(value ?? '').trim()}" is not a price. Use whole rupees, for example 1190.` };
  }
  return { ok: true, value: n };
}

function cleanSizeLabel(value: unknown): string {
  return String(value ?? '').trim().replace(/\s+/g, ' ').slice(0, 40);
}

/**
 * Checks the sizes of one product. Each size needs a label, a whole-rupee price and a whole stock count.
 * A blank price or stock is an error. The old code turned a blank price into ₹499 without telling anyone.
 */
export function parseVariantRows(rows: unknown): ParseResult<VariantInput[]> {
  if (!Array.isArray(rows) || rows.length === 0) {
    return { ok: false, error: 'Add at least one size with a price and stock.' };
  }
  if (rows.length > MAX_VARIANTS_PER_PRODUCT) {
    return { ok: false, error: `A product can have at most ${MAX_VARIANTS_PER_PRODUCT} sizes.` };
  }

  const labels = new Set<string>();
  const variants: VariantInput[] = [];
  for (const raw of rows) {
    const row: Record<string, unknown> = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
    const sizeLabel = cleanSizeLabel(row.sizeLabel);
    if (!sizeLabel) return { ok: false, error: 'Every size needs a label, for example 6ml.' };
    if (labels.has(sizeLabel.toLowerCase())) {
      return { ok: false, error: `The size "${sizeLabel}" is listed twice. Rename or remove one of them.` };
    }
    labels.add(sizeLabel.toLowerCase());

    const price = toFiniteNumber(row.price);
    if (!Number.isInteger(price) || price < 1 || price > MAX_PRICE_INR) {
      return { ok: false, error: `Enter a whole-rupee price for ${sizeLabel} (₹1 or more).` };
    }

    let compareAtPrice: number | null = null;
    const compare = toFiniteNumber(row.compareAtPrice);
    if (!isBlank(row.compareAtPrice) && compare !== 0) {
      if (!Number.isInteger(compare) || compare <= price || compare > MAX_PRICE_INR) {
        return {
          ok: false,
          error: `The old price for ${sizeLabel} must be a whole number above its selling price, or left blank.`,
        };
      }
      compareAtPrice = compare;
    }

    const stock = toFiniteNumber(row.stockQuantity);
    if (!Number.isInteger(stock) || stock < 0 || stock > MAX_STOCK_UNITS) {
      return { ok: false, error: `Enter the stock for ${sizeLabel} as a whole number, 0 or more.` };
    }

    const seen = toFiniteNumber(row.seenStockQuantity);
    variants.push({
      sizeLabel,
      price,
      compareAtPrice,
      stockQuantity: stock,
      seenStockQuantity: Number.isInteger(seen) && seen >= 0 ? seen : null,
    });
  }
  return { ok: true, value: variants };
}

/** The first of base, base-2, base-3 and so on that isTaken reports as free. */
export async function pickUniqueSlug(base: string, isTaken: (slug: string) => Promise<boolean>): Promise<string> {
  if (!(await isTaken(base))) return base;
  for (let n = 2; n < 1000; n += 1) {
    const candidate = `${base}-${n}`;
    if (!(await isTaken(candidate))) return candidate;
  }
  return `${base}-${Date.now()}`;
}

/** The part of a SKU that comes from a size label: "6ml" becomes "6ML". */
export function skuPart(sizeLabel: string): string {
  return sizeLabel.toUpperCase().replace(/[^A-Z0-9]/g, '') || 'SIZE';
}
