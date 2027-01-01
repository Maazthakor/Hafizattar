// Shop insights for the owner, computed from the orders the dashboard already has. Pure functions, so they
// can be tested without a database. Revenue follows the dashboard's Total Revenue rule: every order that is
// not cancelled, counted at the total charged (delivery and gift wrap included).

export interface InsightOrder {
  orderCode: string;
  customerPhone: string;
  /** ISO date-time the order was placed. */
  createdAt: string;
  totalAmount: number;
  discountAmount: number;
  couponCode: string;
  orderStatus: string;
  items: Array<{ productName: string; quantity: number; lineTotal: number }>;
}

export interface StoreInsights {
  windowDays: number;
  /** Orders placed in the window, cancelled ones included. */
  placed: number;
  /** Orders in the window that were not cancelled. */
  sales: number;
  revenue: number;
  averageOrderValue: number;
  cancelledPercent: number;
  couponPercent: number;
  couponDiscount: number;
  /** All-time: customers (by phone) seen, and how many of them ordered at least twice. */
  customers: number;
  repeatCustomerPercent: number;
  topProducts: Array<{ productName: string; units: number; revenue: number }>;
  /** The last 14 India calendar days, oldest first. */
  dailyRevenue: Array<{ day: string; revenue: number; orders: number }>;
}

const IST_OFFSET_MS = 330 * 60_000;
const DAY_MS = 86_400_000;

/** The India calendar date (YYYY-MM-DD) of an ISO date-time. */
export function istDay(iso: string): string {
  return new Date(new Date(iso).getTime() + IST_OFFSET_MS).toISOString().slice(0, 10);
}

/** The last 10 digits of a phone number, so +91, 0 and plain forms of one number match. Empty when there are no digits. */
export function phoneKey(raw: string): string {
  const digits = raw.replace(/\D/g, '');
  return digits.length >= 10 ? digits.slice(-10) : digits;
}

function percent(part: number, whole: number): number {
  return whole > 0 ? Math.round((part / whole) * 100) : 0;
}

export function computeStoreInsights(orders: InsightOrder[], now: Date, windowDays = 30): StoreInsights {
  const nowMs = now.getTime();
  const startMs = nowMs - windowDays * DAY_MS;

  const placedOrders = orders.filter((order) => {
    const time = Date.parse(order.createdAt);
    return Number.isFinite(time) && time >= startMs && time <= nowMs;
  });
  const sales = placedOrders.filter((order) => order.orderStatus !== 'Cancelled');
  const revenue = sales.reduce((total, order) => total + order.totalAmount, 0);
  const couponSales = sales.filter((order) => order.couponCode.trim() !== '');

  const salesByPhone = new Map<string, number>();
  for (const order of orders) {
    if (order.orderStatus === 'Cancelled') continue;
    const key = phoneKey(order.customerPhone);
    if (!key) continue;
    salesByPhone.set(key, (salesByPhone.get(key) ?? 0) + 1);
  }
  let repeatCustomers = 0;
  for (const count of salesByPhone.values()) {
    if (count >= 2) repeatCustomers += 1;
  }

  const byProduct = new Map<string, { units: number; revenue: number }>();
  for (const order of sales) {
    for (const item of order.items) {
      const entry = byProduct.get(item.productName) ?? { units: 0, revenue: 0 };
      entry.units += item.quantity;
      entry.revenue += item.lineTotal;
      byProduct.set(item.productName, entry);
    }
  }
  const topProducts = [...byProduct.entries()]
    .map(([productName, entry]) => ({ productName, units: entry.units, revenue: entry.revenue }))
    .sort((a, b) => b.units - a.units || b.revenue - a.revenue || a.productName.localeCompare(b.productName))
    .slice(0, 5);

  const days: string[] = [];
  for (let offset = 13; offset >= 0; offset -= 1) {
    days.push(istDay(new Date(nowMs - offset * DAY_MS).toISOString()));
  }
  const dailyBuckets = new Map(days.map((day) => [day, { revenue: 0, orders: 0 }]));
  for (const order of sales) {
    const bucket = dailyBuckets.get(istDay(order.createdAt));
    if (bucket) {
      bucket.revenue += order.totalAmount;
      bucket.orders += 1;
    }
  }

  return {
    windowDays,
    placed: placedOrders.length,
    sales: sales.length,
    revenue,
    averageOrderValue: sales.length > 0 ? Math.round(revenue / sales.length) : 0,
    cancelledPercent: percent(placedOrders.length - sales.length, placedOrders.length),
    couponPercent: percent(couponSales.length, sales.length),
    couponDiscount: couponSales.reduce((total, order) => total + order.discountAmount, 0),
    customers: salesByPhone.size,
    repeatCustomerPercent: percent(repeatCustomers, salesByPhone.size),
    topProducts,
    dailyRevenue: days.map((day) => ({
      day,
      revenue: dailyBuckets.get(day)?.revenue ?? 0,
      orders: dailyBuckets.get(day)?.orders ?? 0,
    })),
  };
}
