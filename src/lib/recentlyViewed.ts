// Remembers the products a shopper has opened, on this device only. The rules here are pure: the storage is
// passed in, so tests can use a plain object instead of the browser's localStorage.

export const RECENTLY_VIEWED_STORAGE_KEY = 'alhafiz.recentlyViewed';
export const RECENTLY_VIEWED_LIMIT = 8;

/** The part of the browser storage this module uses. window.localStorage fits it. */
export interface KeyValueStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

function isProductId(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value > 0;
}

/** Puts a product at the front. An earlier copy is removed, and the list keeps at most `limit` ids. */
export function addRecentlyViewed(ids: number[], productId: number, limit = RECENTLY_VIEWED_LIMIT): number[] {
  if (!isProductId(productId)) return ids.slice(0, limit);
  return [productId, ...ids.filter((id) => id !== productId)].slice(0, limit);
}

/** Reads a stored list. Anything unexpected (bad JSON, a value that is not a list, junk entries) is ignored. */
export function parseRecentlyViewed(raw: string | null, limit = RECENTLY_VIEWED_LIMIT): number[] {
  if (!raw) return [];
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return [];
  }
  if (!Array.isArray(parsed)) return [];

  const result: number[] = [];
  for (const value of parsed) {
    if (isProductId(value) && !result.includes(value)) {
      result.push(value);
      if (result.length >= limit) break;
    }
  }
  return result;
}

/** Reads the list from storage. Blocked or unavailable storage (private browsing) gives an empty list. */
export function readRecentlyViewed(store: KeyValueStore | null, limit = RECENTLY_VIEWED_LIMIT): number[] {
  if (!store) return [];
  try {
    return parseRecentlyViewed(store.getItem(RECENTLY_VIEWED_STORAGE_KEY), limit);
  } catch {
    return [];
  }
}

/** Saves the list. A full or blocked storage is ignored: the strip simply does not persist. */
export function writeRecentlyViewed(store: KeyValueStore | null, ids: number[]): void {
  if (!store) return;
  try {
    store.setItem(RECENTLY_VIEWED_STORAGE_KEY, JSON.stringify(ids));
  } catch {
    // Storage is full or blocked. Nothing else depends on this write.
  }
}

/** The products to show, most recent first. Products that are switched off or no longer exist are skipped. */
export function pickRecentlyViewed<T extends { id: number; isActive: boolean }>(
  ids: number[],
  products: T[],
  limit = 4,
): T[] {
  const byId = new Map<number, T>();
  for (const product of products) byId.set(product.id, product);

  const result: T[] = [];
  for (const id of ids) {
    const product = byId.get(id);
    if (product?.isActive) {
      result.push(product);
      if (result.length >= limit) break;
    }
  }
  return result;
}
