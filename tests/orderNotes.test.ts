import assert from 'node:assert/strict';
import test from 'node:test';
import { INTERNAL_NOTE_MAX_LENGTH, normalizeInternalNote } from '../src/lib/orderNotes.ts';

test('a note is trimmed, and control characters are removed', () => {
  assert.equal(normalizeInternalNote('   Call before dispatch  '), 'Call before dispatch');
  assert.equal(normalizeInternalNote('Call\u0000 before\u0007 dispatch'), 'Call before dispatch');
});

test('line breaks and tabs are kept, and Windows line breaks become plain ones', () => {
  assert.equal(normalizeInternalNote('Line one\r\nLine two'), 'Line one\nLine two');
  assert.equal(normalizeInternalNote('a\rb'), 'a\nb');
  assert.equal(normalizeInternalNote('a\tb'), 'a\tb');
});

test('Hindi and Gujarati text is kept as it is', () => {
  const hindi = 'ग्राहक को कॉल करें';
  const gujarati = 'ગ્રાહકને ફોન કરો';
  assert.equal(normalizeInternalNote(hindi), hindi);
  assert.equal(normalizeInternalNote(gujarati), gujarati);
});

test('a long note is cut to the maximum length', () => {
  assert.equal(INTERNAL_NOTE_MAX_LENGTH, 1000);
  assert.equal(normalizeInternalNote('a'.repeat(1500)).length, 1000);
});

test('the cut never splits an emoji in half', () => {
  const cut = normalizeInternalNote('😀'.repeat(1001));
  assert.equal(Array.from(cut).length, 1000);
  assert.ok(Array.from(cut).every((character) => character === '😀'));
});

test('anything that is not text becomes an empty note', () => {
  assert.equal(normalizeInternalNote(undefined), '');
  assert.equal(normalizeInternalNote(null), '');
  assert.equal(normalizeInternalNote(42), '');
  assert.equal(normalizeInternalNote({ note: 'hi' }), '');
  assert.equal(normalizeInternalNote('   '), '');
});
