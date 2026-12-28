import assert from 'node:assert/strict';
import test from 'node:test';
import { parseCsv, toCsvCell } from '../src/lib/csv.ts';

test('a comma inside quotes stays in its own cell', () => {
  const rows = parseCsv('name,description,price6ml\n"Oud Rose","Rose, oud and musk",1190\n');
  assert.deepEqual(rows, [
    ['name', 'description', 'price6ml'],
    ['Oud Rose', 'Rose, oud and musk', '1190'],
  ]);
});

test('doubled quotes become one quote, and Windows line breaks work', () => {
  const rows = parseCsv('name,note\r\n"Say ""hi""",ok\r\n');
  assert.deepEqual(rows, [
    ['name', 'note'],
    ['Say "hi"', 'ok'],
  ]);
});

test('a line break inside quotes stays in the cell, and blank lines are dropped', () => {
  const rows = parseCsv('name,desc\n\n"Amber","line one\nline two"\n\n');
  assert.deepEqual(rows, [
    ['name', 'desc'],
    ['Amber', 'line one\nline two'],
  ]);
});

test('a byte order mark at the start of the file is ignored', () => {
  assert.deepEqual(parseCsv('\uFEFFname,stock\nAmber,0\n'), [
    ['name', 'stock'],
    ['Amber', '0'],
  ]);
});

test('a missing last cell is kept as an empty cell', () => {
  assert.deepEqual(parseCsv('a,b,c\n1,2,\n'), [
    ['a', 'b', 'c'],
    ['1', '2', ''],
  ]);
});

test('an export cell is quoted only when it needs to be', () => {
  assert.equal(toCsvCell('Amber'), 'Amber');
  assert.equal(toCsvCell('Rose, oud'), '"Rose, oud"');
  assert.equal(toCsvCell('Say "hi"'), '"Say ""hi"""');
  assert.equal(toCsvCell(1190), '1190');
  assert.equal(toCsvCell(null), '');
});

test('an export cell that starts like a formula is shown as text', () => {
  assert.equal(toCsvCell('=HYPERLINK("http://x")'), '"\'=HYPERLINK(""http://x"")"');
  assert.equal(toCsvCell('+91 98765'), "'+91 98765");
  assert.equal(toCsvCell('@name'), "'@name");
});
