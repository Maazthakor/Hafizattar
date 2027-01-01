import assert from 'node:assert/strict';
import test from 'node:test';
import {
  RECENTLY_VIEWED_LIMIT,
  RECENTLY_VIEWED_STORAGE_KEY,
  addRecentlyViewed,
  parseRecentlyViewed,
  pickRecentlyViewed,
  readRecentlyViewed,
  writeRecentlyViewed,
  type KeyValueStore,
} from '../src/lib/recentlyViewed.ts';

function memoryStore(initial: Record<string, string> = {}): KeyValueStore & { data: Record<string, string> } {
  const data = { ...initial };
  return {
    data,
    getItem: (key) => (key in data ? data[key] : null),
    setItem: (key, value) => {
      data[key] = value;
    },
  };
}

test('the storage key and the list size are fixed', () => {
  assert.equal(RECENTLY_VIEWED_STORAGE_KEY, 'alhafiz.recentlyViewed');
  assert.equal(RECENTLY_VIEWED_LIMIT, 8);
});

test('a product that is opened moves to the front without being listed twice', () => {
  assert.deepEqual(addRecentlyViewed([1, 2, 3], 2), [2, 1, 3]);
  assert.deepEqual(addRecentlyViewed([], 5), [5]);
  assert.deepEqual(addRecentlyViewed([4], 4), [4]);
});

test('the list keeps only the most recent products', () => {
  const full = [1, 2, 3, 4, 5, 6, 7, 8];
  const next = addRecentlyViewed(full, 9);
  assert.equal(next.length, RECENTLY_VIEWED_LIMIT);
  assert.deepEqual(next, [9, 1, 2, 3, 4, 5, 6, 7]);
  assert.deepEqual(addRecentlyViewed([1, 2, 3], 4, 2), [4, 1]);
});

test('ids that are not positive whole numbers are not recorded', () => {
  assert.deepEqual(addRecentlyViewed([1, 2], 0), [1, 2]);
  assert.deepEqual(addRecentlyViewed([1, 2], -3), [1, 2]);
  assert.deepEqual(addRecentlyViewed([1, 2], 1.5), [1, 2]);
  assert.deepEqual(addRecentlyViewed([1, 2], Number.NaN), [1, 2]);
});

test('stored values that are not a list are ignored', () => {
  assert.deepEqual(parseRecentlyViewed(null), []);
  assert.deepEqual(parseRecentlyViewed(''), []);
  assert.deepEqual(parseRecentlyViewed('not json'), []);
  assert.deepEqual(parseRecentlyViewed('{"a":1}'), []);
  assert.deepEqual(parseRecentlyViewed('"7"'), []);
});

test('junk entries and duplicates in a stored list are dropped', () => {
  assert.deepEqual(parseRecentlyViewed('[1,"2",3.5,-4,0,1,3,3]'), [1, 3]);
  assert.deepEqual(parseRecentlyViewed('[1,2,3,4]', 2), [1, 2]);
});

test('reading from storage returns the saved list, and blocked storage gives an empty list', () => {
  const store = memoryStore({ [RECENTLY_VIEWED_STORAGE_KEY]: '[5,2]' });
  assert.deepEqual(readRecentlyViewed(store), [5, 2]);
  assert.deepEqual(readRecentlyViewed(null), []);

  const blocked: KeyValueStore = {
    getItem: () => {
      throw new Error('storage blocked');
    },
    setItem: () => {
      throw new Error('storage blocked');
    },
  };
  assert.deepEqual(readRecentlyViewed(blocked), []);
});

test('writing to storage saves the list, and a failed write does not throw', () => {
  const store = memoryStore();
  writeRecentlyViewed(store, [3, 1]);
  assert.equal(store.data[RECENTLY_VIEWED_STORAGE_KEY], '[3,1]');

  const full: KeyValueStore = {
    getItem: () => null,
    setItem: () => {
      throw new Error('quota exceeded');
    },
  };
  assert.doesNotThrow(() => writeRecentlyViewed(full, [1]));
  assert.doesNotThrow(() => writeRecentlyViewed(null, [1]));
});

test('the strip shows products in viewing order, skipping switched-off and removed ones', () => {
  const products = [
    { id: 1, name: 'Oud', isActive: true },
    { id: 3, name: 'Musk', isActive: false },
    { id: 7, name: 'Rose', isActive: true },
  ];
  const picked = pickRecentlyViewed([3, 9, 1, 7], products);
  assert.deepEqual(
    picked.map((product) => product.name),
    ['Oud', 'Rose'],
  );
  assert.deepEqual(
    pickRecentlyViewed([1, 7], products, 1).map((product) => product.id),
    [1],
  );
  assert.deepEqual(pickRecentlyViewed([], products), []);
});
