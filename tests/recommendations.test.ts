import assert from 'node:assert/strict';
import test from 'node:test';
import {
  hasStockNow,
  noteTokens,
  pickPairings,
  scorePairing,
  type PairingCandidate,
} from '../src/lib/recommendations.ts';

const make = (overrides: Partial<PairingCandidate> & { id: number; name: string }): PairingCandidate => ({
  categoryId: 9,
  fragranceFamily: 'Woody',
  topNotes: '',
  middleNotes: '',
  baseNotes: '',
  isBestSeller: false,
  isActive: true,
  variants: [{ stockQuantity: 5 }],
  ...overrides,
});

const viewing = make({
  id: 1,
  name: 'Taif Rose',
  categoryId: 2,
  fragranceFamily: 'Floral',
  topNotes: 'Bergamot, Rose',
  middleNotes: 'Taif Rose',
  baseNotes: 'Musk',
});

test('note text is split into lower-case notes, with empty parts dropped', () => {
  assert.deepEqual([...noteTokens('Rose, Oud; Saffron', ' ', 'oud')].sort(), ['oud', 'rose', 'saffron']);
  assert.equal(noteTokens('').size, 0);
});

test('a product is in stock when at least one size has stock', () => {
  assert.equal(hasStockNow({ variants: [{ stockQuantity: 0 }, { stockQuantity: 3 }] }), true);
  assert.equal(hasStockNow({ variants: [{ stockQuantity: 0 }] }), false);
  assert.equal(hasStockNow({ variants: [] }), false);
});

test('a match scores for category, family, shared notes and being a bestseller', () => {
  const candidate = make({
    id: 2,
    name: 'Rose Dew',
    categoryId: 2,
    fragranceFamily: 'floral',
    topNotes: 'Rose',
    isBestSeller: true,
  });
  // Same category (2) + same family, ignoring case (2) + one shared note, Rose (1) + bestseller (1).
  assert.equal(scorePairing(viewing, candidate), 6);
});

test('shared notes count at most three', () => {
  const candidate = make({
    id: 2,
    name: 'Notes Heavy',
    categoryId: 9,
    fragranceFamily: 'Woody',
    topNotes: 'Bergamot, Rose, Musk',
    middleNotes: 'Taif Rose',
    baseNotes: 'Bergamot, Musk',
  });
  // Shared: bergamot, rose, taif rose, musk. That is four, but the score caps notes at three.
  assert.equal(scorePairing(viewing, candidate), 3);
});

test('suggestions leave out the product itself and switched-off products', () => {
  const candidates = [
    viewing,
    make({ id: 2, name: 'Switched Off', categoryId: 2, fragranceFamily: 'Floral', isActive: false }),
    make({ id: 3, name: 'Available', categoryId: 2, fragranceFamily: 'Floral' }),
  ];
  assert.deepEqual(
    pickPairings(viewing, candidates).map((product) => product.name),
    ['Available'],
  );
});

test('products with a size in stock come before sold-out ones, even when the sold-out one matches better', () => {
  const amber = make({ id: 2, name: 'Amber Dreams', categoryId: 2, fragranceFamily: 'Floral' });
  const bakhoor = make({ id: 3, name: 'Bakhoor Oud', topNotes: 'Rose' });
  const cedar = make({
    id: 4,
    name: 'Cedar Blend',
    categoryId: 2,
    fragranceFamily: 'Woody',
    topNotes: 'Bergamot',
    variants: [{ stockQuantity: 0 }],
  });
  const eternal = make({
    id: 5,
    name: 'Eternal Rose',
    categoryId: 2,
    fragranceFamily: 'Floral',
    middleNotes: 'Taif Rose',
    isBestSeller: true,
  });
  const dhoop = make({ id: 6, name: 'Dhoop', isActive: false });

  const picks = pickPairings(viewing, [amber, bakhoor, cedar, eternal, dhoop], 4);
  // In stock by score: Eternal Rose 6, Amber Dreams 4, Bakhoor Oud 1. Sold out last: Cedar Blend 3. Dhoop is switched off.
  assert.deepEqual(
    picks.map((product) => product.name),
    ['Eternal Rose', 'Amber Dreams', 'Bakhoor Oud', 'Cedar Blend'],
  );
});

test('the limit is respected, and equal matches are ordered by name', () => {
  const zeta = make({ id: 2, name: 'Zeta Scent' });
  const alpha = make({ id: 3, name: 'Alpha Scent' });
  const picks = pickPairings(viewing, [zeta, alpha], 4);
  assert.deepEqual(
    picks.map((product) => product.name),
    ['Alpha Scent', 'Zeta Scent'],
  );
  assert.equal(pickPairings(viewing, [zeta, alpha], 1).length, 1);
  assert.equal(pickPairings(viewing, [zeta, alpha], 0).length, 0);
});
