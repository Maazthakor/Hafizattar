// Search and status filter for the admin orders list. Pure functions, so they can be tested without the page.

export const ORDER_STATUSES = [
  'Pending',
  'Confirmed',
  'Processing',
  'Shipped',
  'Delivered',
  'Cancelled',
] as const;

export type OrderStatus = (typeof ORDER_STATUSES)[number];
export type OrderStatusFilter = 'all' | OrderStatus;

/** The order fields the search reads. */
export interface OrderSearchFields {
  orderCode: string;
  customerName: string;
  customerPhone: string;
  city: string;
  trackingNumber: string;
  orderStatus: OrderStatus;
}

/** Lower-cases the text and collapses runs of spaces, so "  Asif   Ali " matches "asif ali". */
export function normalizeOrderQuery(raw: string): string {
  return raw.replace(/\s+/g, ' ').trim().toLowerCase();
}

function digitsOnly(text: string): string {
  return text.replace(/\D/g, '');
}

/**
 * The digits of a phone search. A full international form ("+91 98765 43210", 12 digits starting with 91)
 * is reduced to the 10-digit mobile number, so it finds numbers saved without the country code.
 */
export function phoneSearchDigits(query: string): string {
  const digits = digitsOnly(query);
  if (digits.length === 12 && digits.startsWith('91')) return digits.slice(2);
  return digits;
}

/**
 * Does the order match the search text? Empty text matches every order. Text is matched inside the order
 * code, customer name, city and tracking number. Digits are matched inside the phone number, but only once
 * at least four digits are typed, so a single stray digit does not match every order.
 */
export function orderMatchesQuery(order: OrderSearchFields, rawQuery: string): boolean {
  const query = normalizeOrderQuery(rawQuery);
  if (!query) return true;

  const textFields = [order.orderCode, order.customerName, order.city, order.trackingNumber];
  if (textFields.some((field) => (field ?? '').toLowerCase().includes(query))) return true;

  const phoneQuery = phoneSearchDigits(query);
  if (phoneQuery.length >= 4) {
    return digitsOnly(order.customerPhone ?? '').includes(phoneQuery);
  }
  return false;
}

export function isOrderStatusFilter(value: string): value is OrderStatusFilter {
  return value === 'all' || (ORDER_STATUSES as readonly string[]).includes(value);
}

/** Orders that match both the search text and the status. Returns a new array; the input is not changed. */
export function filterOrders<T extends OrderSearchFields>(
  orders: T[],
  rawQuery: string,
  status: OrderStatusFilter,
): T[] {
  return orders.filter(
    (order) => (status === 'all' || order.orderStatus === status) && orderMatchesQuery(order, rawQuery),
  );
}

/** How many orders are in each status. Every status is present, even when its count is zero. */
export function countOrdersByStatus(
  orders: Array<Pick<OrderSearchFields, 'orderStatus'>>,
): Record<OrderStatus, number> {
  const counts = Object.fromEntries(ORDER_STATUSES.map((status) => [status, 0])) as Record<OrderStatus, number>;
  for (const order of orders) {
    if (order.orderStatus in counts) counts[order.orderStatus] += 1;
  }
  return counts;
}
