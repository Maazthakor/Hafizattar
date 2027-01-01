// Flags orders that may be a double submission: the same phone number and the same amount, placed close together
// (someone taps Pay twice, or the page is submitted twice). Pure, so the rule can be tested. The owner decides
// what to do with a flagged order; nothing is cancelled automatically.

import { phoneKey } from './insights';

export const DUPLICATE_WINDOW_MINUTES = 15;

export interface DuplicateCheckOrder {
  id: number;
  customerPhone: string;
  totalAmount: number;
  /** ISO date-time the order was placed. */
  createdAt: string;
  orderStatus: string;
}

/**
 * The ids of orders that have a sibling with the same phone and amount placed no more than `windowMinutes` before
 * or after them. Cancelled orders are left out, so a cancelled duplicate does not flag the order that was kept.
 */
export function findPossibleDuplicateOrderIds(
  orders: DuplicateCheckOrder[],
  windowMinutes = DUPLICATE_WINDOW_MINUTES,
): Set<number> {
  const windowMs = windowMinutes * 60_000;
  const groups = new Map<string, Array<{ id: number; time: number }>>();

  for (const order of orders) {
    if (order.orderStatus === 'Cancelled') continue;
    const key = phoneKey(order.customerPhone);
    const time = Date.parse(order.createdAt);
    if (!key || Number.isNaN(time)) continue;
    const groupKey = `${key}|${order.totalAmount}`;
    const group = groups.get(groupKey) ?? [];
    group.push({ id: order.id, time });
    groups.set(groupKey, group);
  }

  const flagged = new Set<number>();
  for (const group of groups.values()) {
    if (group.length < 2) continue;
    group.sort((a, b) => a.time - b.time);
    for (let index = 1; index < group.length; index += 1) {
      if (group[index].time - group[index - 1].time <= windowMs) {
        flagged.add(group[index - 1].id);
        flagged.add(group[index].id);
      }
    }
  }
  return flagged;
}
