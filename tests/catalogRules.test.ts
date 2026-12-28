import assert from 'node:assert/strict';
import test from 'node:test';
import {
  last10Digits,
  normalizeWhatsappDigits,
  parsePriceCell,
  parseStockCell,
  parseVariantRows,
  pickUniqueSlug,
  skuPart,
  toFiniteNumber,
} from '../src/lib/catalogRules.ts';

test('a blank field is not a number, so it cannot quietly become a price of 0', () => {
  assert.ok(Number.isNaN(toFiniteNumber('')));
  assert.ok(Number.isNaN(toFiniteNumber('   ')));
  assert.ok(Number.isNaN(toFiniteNumber(null)));
  assert.ok(Number.isNaN(toFiniteNumber(undefined)));
  assert.equal(toFiniteNumber(' 1190 '), 1190);
  assert.equal(toFiniteNumber(0), 0);
});

test('a WhatsApp number gets the 91 country code when it is missing', () => {
  assert.equal(normalizeWhatsappDigits('+91 98765 43210'), '919876543210');
  assert.equal(normalizeWhatsappDigits('9876543210'), '919876543210');
  assert.equal(normalizeWhatsappDigits('09876543210'), '919876543210');
  assert.equal(normalizeWhatsappDigits(''), '');
});

test('phone numbers match on their last 10 digits', () => {
  assert.equal(last10Digits('+919876543210'), '9876543210');
  assert.equal(last10Digits('919876543210'), '9876543210');
  assert.equal(last10Digits('9876543210'), '9876543210');
  assert.equal(last10Digits('12'), '12');
});

test('a valid size list is accepted, and a blank old price is stored as null', () => {
  const result = parseVariantRows([
    { sizeLabel: '3ml', price: '590', compareAtPrice: '', stockQuantity: '25' },
    { sizeLabel: '6ml', price: 1090, compareAtPrice: 1200, stockQuantity: 0, seenStockQuantity: 0 },
  ]);
  assert.equal(result.ok, true);
  if (!result.ok) return;
  assert.deepEqual(result.value, [
    { sizeLabel: '3ml', price: 590, compareAtPrice: null, stockQuantity: 25, seenStockQuantity: null },
    { sizeLabel: '6ml', price: 1090, compareAtPrice: 1200, stockQuantity: 0, seenStockQuantity: 0 },
  ]);
});

test('a blank price is an error, never a silent ₹499', () => {
  const result = parseVariantRows([{ sizeLabel: '6ml', price: '', stockQuantity: '5' }]);
  assert.equal(result.ok, false);
  if (result.ok) return;
  assert.match(result.error, /price for 6ml/);
});

test('a zero or negative price is rejected', () => {
  assert.equal(parseVariantRows([{ sizeLabel: '6ml', price: '0', stockQuantity: '5' }]).ok, false);
  assert.equal(parseVariantRows([{ sizeLabel: '6ml', price: '-5', stockQuantity: '5' }]).ok, false);
});

test('a blank stock is an error, and a stock of zero is allowed', () => {
  assert.equal(parseVariantRows([{ sizeLabel: '6ml', price: '900', stockQuantity: '' }]).ok, false);
  assert.equal(parseVariantRows([{ sizeLabel: '6ml', price: '900', stockQuantity: '0' }]).ok, true);
});

test('fractions are rejected for price and stock', () => {
  assert.equal(parseVariantRows([{ sizeLabel: '6ml', price: '1190.5', stockQuantity: '5' }]).ok, false);
  assert.equal(parseVariantRows([{ sizeLabel: '6ml', price: '1190', stockQuantity: '2.5' }]).ok, false);
});

test('the old price must be above the selling price', () => {
  const result = parseVariantRows([{ sizeLabel: '6ml', price: '1190', compareAtPrice: '1000', stockQuantity: '5' }]);
  assert.equal(result.ok, false);
});

test('a size listed twice is rejected, ignoring case and extra spaces', () => {
  const result = parseVariantRows([
    { sizeLabel: '6ml', price: '900', stockQuantity: '5' },
    { sizeLabel: ' 6ML ', price: '950', stockQuantity: '5' },
  ]);
  assert.equal(result.ok, false);
});

test('a product needs at least one size and no more than the limit', () => {
  assert.equal(parseVariantRows([]).ok, false);
  assert.equal(parseVariantRows(undefined).ok, false);
  const tooMany = Array.from({ length: 31 }, (_, i) => ({ sizeLabel: `s${i}`, price: '100', stockQuantity: '1' }));
  assert.equal(parseVariantRows(tooMany).ok, false);
});

test('a CSV stock cell: blank uses the fallback, a typed 0 stays 0', () => {
  assert.deepEqual(parseStockCell('', 20), { ok: true, value: 20 });
  assert.deepEqual(parseStockCell('0', 20), { ok: true, value: 0 });
  assert.equal(parseStockCell('-3', 20).ok, false);
  assert.equal(parseStockCell('abc', 20).ok, false);
});

test('a CSV price cell must be whole rupees', () => {
  assert.deepEqual(parsePriceCell('1190'), { ok: true, value: 1190 });
  assert.equal(parsePriceCell('').ok, false);
  assert.equal(parsePriceCell('0').ok, false);
  assert.equal(parsePriceCell('12.5').ok, false);
});

test('a taken slug gets the next free number', async () => {
  const taken = new Set(['oud-rose', 'oud-rose-2']);
  assert.equal(await pickUniqueSlug('oud-rose', async (c) => taken.has(c)), 'oud-rose-3');
  assert.equal(await pickUniqueSlug('amber', async () => false), 'amber');
});

test('SKU parts are upper-case letters and digits only', () => {
  assert.equal(skuPart('6ml'), '6ML');
  assert.equal(skuPart('3 × 6ml Coffret'), '36MLCOFFRET');
  assert.equal(skuPart('—'), 'SIZE');
});
