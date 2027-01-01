import assert from 'node:assert/strict';
import test from 'node:test';
import {
  DUPLICATE_WINDOW_MINUTES,
  findPossibleDuplicateOrderIds,
  type DuplicateCheckOrder,
} from '../src/lib/duplicateOrders.ts';

const order = (
  id: number,
  customerPhone: string,
  totalAmount: number,
  createdAt: string,
  orderStatus = 'Pending',
): DuplicateCheckOrder => ({ id, customerPhone, totalAmount, createdAt, orderStatus });

const sorted = (ids: Set<number>) => [...ids].sort((a, b) => a - b);

test('the window is 15 minutes by default', () => {
  assert.equal(DUPLICATE_WINDOW_MINUTES, 15);
});

test('a double tap on Pay (same phone and amount a few minutes apart) flags both orders', () => {
  const flagged = findPossibleDuplicateOrderIds([
    order(1, '9876543210', 1000, '2027-03-01T10:00:00Z'),
    order(2, '+91 98765 43210', 1000, '2027-03-01T10:05:00Z'),
  ]);
  assert.deepEqual(sorted(flagged), [1, 2]);
});

test('orders placed more than the window apart are not flagged', () => {
  const flagged = findPossibleDuplicateOrderIds([
    order(4, '9000011122', 500, '2027-03-02T10:00:00Z'),
    order(5, '9000011122', 500, '2027-03-02T10:20:00Z'),
  ]);
  assert.deepEqual(sorted(flagged), []);
  assert.deepEqual(sorted(findPossibleDuplicateOrderIds([
    order(4, '9000011122', 500, '2027-03-02T10:00:00Z'),
    order(5, '9000011122', 500, '2027-03-02T10:20:00Z'),
  ], 30)), [4, 5]);
});

test('the same phone with a different amount is not a duplicate', () => {
  const flagged = findPossibleDuplicateOrderIds([
    order(6, '8123456780', 300, '2027-03-03T09:00:00Z'),
    order(7, '8123456780', 350, '2027-03-03T09:01:00Z'),
  ]);
  assert.deepEqual(sorted(flagged), []);
});

test('a cancelled order never flags the order that was kept', () => {
  const flagged = findPossibleDuplicateOrderIds([
    order(8, '7000000001', 900, '2027-03-04T08:00:00Z'),
    order(9, '7000000001', 900, '2027-03-04T08:02:00Z', 'Cancelled'),
  ]);
  assert.deepEqual(sorted(flagged), []);
});

test('a run of three close orders flags all three', () => {
  const flagged = findPossibleDuplicateOrderIds([
    order(10, '9111111111', 200, '2027-03-05T12:00:00Z'),
    order(11, '9111111111', 200, '2027-03-05T12:10:00Z'),
    order(12, '9111111111', 200, '2027-03-05T12:20:00Z'),
  ]);
  assert.deepEqual(sorted(flagged), [10, 11, 12]);
});

test('different phone numbers with the same amount at the same time are not duplicates', () => {
  const flagged = findPossibleDuplicateOrderIds([
    order(1, '9876543210', 1000, '2027-03-01T10:00:00Z'),
    order(2, '9876543210', 1000, '2027-03-01T10:05:00Z'),
    order(13, '9222222222', 1000, '2027-03-01T10:02:00Z'),
  ]);
  assert.deepEqual(sorted(flagged), [1, 2]);
});

test('orders without a phone number or with an unreadable time are skipped', () => {
  const flagged = findPossibleDuplicateOrderIds([
    order(14, '', 50, '2027-03-06T00:00:00Z'),
    order(15, '', 50, '2027-03-06T00:01:00Z'),
    order(16, '9333333333', 70, 'not a date'),
    order(17, '9333333333', 70, '2027-03-06T00:01:00Z'),
  ]);
  assert.deepEqual(sorted(flagged), []);
});

test('the whole list gives the expected set of flagged orders', () => {
  const flagged = findPossibleDuplicateOrderIds([
    order(1, '9876543210', 1000, '2027-03-01T10:00:00Z'),
    order(2, '+91 98765 43210', 1000, '2027-03-01T10:05:00Z'),
    order(3, '9876543210', 1000, '2027-03-01T11:00:00Z'),
    order(4, '9000011122', 500, '2027-03-02T10:00:00Z'),
    order(5, '9000011122', 500, '2027-03-02T10:20:00Z'),
    order(10, '9111111111', 200, '2027-03-05T12:00:00Z'),
    order(11, '9111111111', 200, '2027-03-05T12:10:00Z'),
    order(12, '9111111111', 200, '2027-03-05T12:20:00Z'),
  ]);
  assert.deepEqual(sorted(flagged), [1, 2, 10, 11, 12]);
});
