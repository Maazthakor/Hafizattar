import assert from 'node:assert/strict';
import test from 'node:test';
import { attentionItems } from '../src/lib/attention.ts';

test('nothing is listed when every count is zero', () => {
  assert.deepEqual(
    attentionItems({ pendingOrders: 0, possibleDuplicates: 0, newEnquiries: 0, readyBackInStock: 0, lowStock: 0 }),
    [],
  );
});

test('counts that have not loaded yet, or are not usable, are left out rather than shown as a problem', () => {
  assert.deepEqual(attentionItems({}), []);
  assert.deepEqual(attentionItems({ pendingOrders: -3, lowStock: Number.NaN }), []);
  assert.deepEqual(attentionItems({ newEnquiries: undefined, readyBackInStock: undefined }), []);
});

test('each item says how many, in singular or plural', () => {
  const [one] = attentionItems({ newEnquiries: 1 });
  assert.equal(one.text, '1 new customer enquiry to read');
  const [many] = attentionItems({ newEnquiries: 4 });
  assert.equal(many.text, '4 new customer enquiries to read');
  assert.equal(attentionItems({ lowStock: 1 })[0].text, '1 size running low');
  assert.equal(attentionItems({ lowStock: 2 })[0].text, '2 sizes running low');
  assert.equal(attentionItems({ readyBackInStock: 1 })[0].text, '1 back-in-stock request ready to send');
});

test('items keep a fixed order, whatever order the counts are given in', () => {
  const items = attentionItems({ lowStock: 1, readyBackInStock: 2, pendingOrders: 3, newEnquiries: 4, possibleDuplicates: 5 });
  assert.deepEqual(
    items.map((item) => item.key),
    ['pendingOrders', 'possibleDuplicates', 'newEnquiries', 'readyBackInStock', 'lowStock'],
  );
  assert.deepEqual(
    items.map((item) => item.count),
    [3, 5, 4, 2, 1],
  );
});

test('a fractional count is rounded down, and only the non-zero items are listed', () => {
  const items = attentionItems({ pendingOrders: 2.7, possibleDuplicates: 0, lowStock: 0.5 });
  assert.deepEqual(items, [{ key: 'pendingOrders', count: 2, text: '2 orders waiting to be accepted' }]);
});
