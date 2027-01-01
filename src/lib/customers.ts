// The owner's customer list, built from the orders in the dashboard. Pure functions, so the rules can be tested
// without the page.
//
// Cancelled orders are not counted. The customers table in the database is not used here: its totals go up
// when an order is placed and are never reduced when that order is cancelled.

import { toCsvCell } from './csv';
import { istDay, phoneKey } from './insights';
import { normalizeOrderQuery, phoneSearchDigits } from './orderSearch';

export const VIP_ORDER_COUNT = 3;
export const VIP_SPEND_INR = 15000;
export const LAPSED_AFTER_DAYS = 90;

const DAY_MS = 86_400_000;

/** The order fields the customer list reads. The dashboard's OrderDTO has all of them. */
export interface CustomerOrderInput {
  customerName: string;
  customerPhone: string;
  city: string;
  /** ISO date-time the order was placed. */
  createdAt: string;
  totalAmount: number;
  orderStatus: string;
}

export interface CustomerSummary {
  /** The last 10 digits of the phone number. Orders are grouped by this, so +91, 0 and plain forms match. */
  key: string;
  /** The name on the most recent order. Empty when no name was given. */
  name: string;
  /** The phone number as typed on the most recent order. */
  phone: string;
  /** The city on the most recent order that had one. */
  city: string;
  orderCount: number;
  totalSpent: number;
  firstOrderAt: string;
  lastOrderAt: string;
  daysSinceLastOrder: number;
  isRepeat: boolean;
  isVip: boolean;
  isLapsed: boolean;
}

export type CustomerSegment = 'all' | 'vip' | 'repeat' | 'new' | 'lapsed';

function timeOf(iso: string): number {
  const time = Date.parse(iso);
  return Number.isNaN(time) ? 0 : time;
}

/**
 * One row per customer, from the orders that are not cancelled. Highest spend first, then by name.
 * A customer is a VIP after 3 orders or ₹15,000 in total. A customer is lapsed after 90 days without an order.
 */
export function summarizeCustomers(orders: CustomerOrderInput[], now: Date): CustomerSummary[] {
  const counted = orders
    .filter((order) => order.orderStatus !== 'Cancelled' && phoneKey(order.customerPhone) !== '')
    .slice()
    .sort((a, b) => timeOf(a.createdAt) - timeOf(b.createdAt));

  type Running = Omit<CustomerSummary, 'daysSinceLastOrder' | 'isRepeat' | 'isVip' | 'isLapsed'>;
  const byKey = new Map<string, Running>();

  // Orders are read oldest first, so the name, phone and city end up as the most recent ones.
  for (const order of counted) {
    const key = phoneKey(order.customerPhone);
    const name = order.customerName.trim();
    const existing = byKey.get(key);
    if (!existing) {
      byKey.set(key, {
        key,
        name,
        phone: order.customerPhone,
        city: order.city,
        orderCount: 1,
        totalSpent: order.totalAmount,
        firstOrderAt: order.createdAt,
        lastOrderAt: order.createdAt,
      });
      continue;
    }
    existing.orderCount += 1;
    existing.totalSpent += order.totalAmount;
    existing.lastOrderAt = order.createdAt;
    existing.phone = order.customerPhone;
    existing.name = name || existing.name;
    existing.city = order.city || existing.city;
  }

  const nowMs = now.getTime();
  return [...byKey.values()]
    .map((customer) => {
      const lastMs = Date.parse(customer.lastOrderAt);
      const daysSinceLastOrder = Number.isNaN(lastMs) ? 0 : Math.max(0, Math.floor((nowMs - lastMs) / DAY_MS));
      return {
        ...customer,
        daysSinceLastOrder,
        isRepeat: customer.orderCount >= 2,
        isVip: customer.orderCount >= VIP_ORDER_COUNT || customer.totalSpent >= VIP_SPEND_INR,
        isLapsed: daysSinceLastOrder >= LAPSED_AFTER_DAYS,
      };
    })
    .sort((a, b) => b.totalSpent - a.totalSpent || a.name.localeCompare(b.name));
}

function matchesSegment(customer: CustomerSummary, segment: CustomerSegment): boolean {
  switch (segment) {
    case 'vip':
      return customer.isVip;
    case 'repeat':
      return customer.isRepeat;
    case 'new':
      return customer.orderCount === 1;
    case 'lapsed':
      return customer.isLapsed;
    default:
      return true;
  }
}

/** Customers in the segment whose name, city or phone matches the search text. Phone digits need four or more. */
export function filterCustomers(
  customers: CustomerSummary[],
  rawQuery: string,
  segment: CustomerSegment,
): CustomerSummary[] {
  const query = normalizeOrderQuery(rawQuery);
  const phoneQuery = phoneSearchDigits(query);
  return customers.filter((customer) => {
    if (!matchesSegment(customer, segment)) return false;
    if (!query) return true;
    if (customer.name.toLowerCase().includes(query) || customer.city.toLowerCase().includes(query)) return true;
    return phoneQuery.length >= 4 && customer.key.includes(phoneQuery);
  });
}

/** How many customers are in each segment. "all" is every customer. */
export function countCustomersBySegment(customers: CustomerSummary[]): Record<CustomerSegment, number> {
  const counts: Record<CustomerSegment, number> = { all: customers.length, vip: 0, repeat: 0, new: 0, lapsed: 0 };
  for (const customer of customers) {
    if (customer.isVip) counts.vip += 1;
    if (customer.isRepeat) counts.repeat += 1;
    if (customer.orderCount === 1) counts.new += 1;
    if (customer.isLapsed) counts.lapsed += 1;
  }
  return counts;
}

/** The WhatsApp number with the country code (91 for a 10-digit mobile), digits only. Used for wa.me links. */
export function whatsAppNumberFor(phone: string): string {
  const key = phoneKey(phone);
  return key.length === 10 ? `91${key}` : key;
}

function firstNameOf(name: string): string {
  const first = name.trim().split(/\s+/)[0] ?? '';
  return first || 'there';
}

/** A draft for a customer who has not ordered for a while. The owner reads it, edits it if needed, and sends it. */
export function winBackMessage(name: string, shopName: string): string {
  return `Assalamu Alaikum ${firstNameOf(name)}, it has been a while since your last order with ${shopName}. If we can help you find your next attar, just reply to this message.`;
}

/** A draft thank-you for a customer after an order. The owner reads it, edits it if needed, and sends it. */
export function thankYouMessage(name: string, shopName: string): string {
  return `Assalamu Alaikum ${firstNameOf(name)}, thank you for ordering from ${shopName}. We hope you are enjoying your attar. If you need anything, just reply to this message.`;
}

export const CUSTOMER_CSV_HEADER = [
  'Name',
  'WhatsApp number',
  'City',
  'Orders',
  'Total spent (INR)',
  'First order',
  'Last order',
  'VIP',
  'Repeat',
  'Lapsed',
];

function yesNo(value: boolean): string {
  return value ? 'yes' : 'no';
}

/** The customer list as CSV text. Cells that could run as a spreadsheet formula are escaped by toCsvCell. */
export function customersToCsv(customers: CustomerSummary[]): string {
  const lines = [CUSTOMER_CSV_HEADER.join(',')];
  for (const customer of customers) {
    const cells = [
      customer.name,
      whatsAppNumberFor(customer.phone),
      customer.city,
      customer.orderCount,
      customer.totalSpent,
      istDay(customer.firstOrderAt),
      istDay(customer.lastOrderAt),
      yesNo(customer.isVip),
      yesNo(customer.isRepeat),
      yesNo(customer.isLapsed),
    ];
    lines.push(cells.map(toCsvCell).join(','));
  }
  return `${lines.join('\r\n')}\r\n`;
}
