import { useCallback, useEffect, useState } from 'react';
import {
  addRecentlyViewed,
  readRecentlyViewed,
  writeRecentlyViewed,
  type KeyValueStore,
} from './recentlyViewed';

function browserStore(): KeyValueStore | null {
  try {
    return typeof window === 'undefined' ? null : window.localStorage;
  } catch {
    // Accessing localStorage can throw when the browser blocks storage.
    return null;
  }
}

function sameIds(a: number[], b: number[]): boolean {
  return a.length === b.length && a.every((id, index) => id === b[index]);
}

/** The product ids this device has opened recently (most recent first), and a function to record one. */
export function useRecentlyViewed(): { recentIds: number[]; rememberProduct: (productId: number) => void } {
  const [recentIds, setRecentIds] = useState<number[]>(() => readRecentlyViewed(browserStore()));

  useEffect(() => {
    writeRecentlyViewed(browserStore(), recentIds);
  }, [recentIds]);

  const rememberProduct = useCallback((productId: number) => {
    setRecentIds((previous) => {
      const next = addRecentlyViewed(previous, productId);
      return sameIds(next, previous) ? previous : next;
    });
  }, []);

  return { recentIds, rememberProduct };
}
