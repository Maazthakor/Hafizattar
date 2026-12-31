import assert from 'node:assert/strict';
import test from 'node:test';
import { isValidUpiId } from '../src/lib/upi.ts';

test('accepts typical UPI handles, ignoring surrounding spaces', () => {
  for (const id of ['shop@okicici', 'alhafiz.perfume@okaxis', '9876543210@ybl', 'my-shop_01@paytm', '  shop@okicici  ']) {
    assert.equal(isValidUpiId(id), true, id);
  }
});

test('rejects values that are not name@bank', () => {
  for (const id of ['shop', 'shop@', '@okicici', 'shop@ok icici', 'shop@@okicici', 'shop@123', 'https://example.com', 'a@b']) {
    assert.equal(isValidUpiId(id), false, id);
  }
});
