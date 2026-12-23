// Stock and payment state changes that happen after an order is placed. Each one locks the
// order row first, so the expiry sweep, Razorpay callbacks and the shopkeeper cannot
// overwrite each other.
import { and, eq, gte, inArray, lt, ne, or, sql } from 'drizzle-orm';
import type { db as appDb } from './index.ts';
import { inventoryLogs, orderItems, orders, payments, productVariants } from './schema.ts';

type Database = typeof appDb;
type Transaction = Parameters<Parameters<Database['transaction']>[0]>[0];

const ONLINE_HOLD_MS = 30 * 60_000;
const DEFAULT_MANUAL_HOLD_HOURS = 72;

// payments.status written by the expiry sweep. It marks a cancellation nobody chose,
// which a late payment is therefore allowed to undo.
export const PAYMENT_EXPIRED = 'expired';

const PAID_AFTER_CANCEL_NOTE = '[PAID AFTER CANCELLATION: refund, or reopen the order to fulfil it]';
const EXPIRED_NOTE = '[Auto-cancelled: payment not confirmed in time. If the customer has paid, reopen the order]';

function withNote(note: string, existing: string): string {
  return existing ? `${note}\n${existing}` : note;
}

/** Hold time for unpaid UPI/COD orders from UNPAID_ORDER_HOLD_HOURS; null means never expire them. */
export function resolveManualHoldMs(raw: string | undefined): number | null {
  const parsed = raw?.trim() ? Number(raw) : DEFAULT_MANUAL_HOLD_HOURS;
  if (parsed === 0) return null;
  const hours = Number.isFinite(parsed) && parsed > 0 ? parsed : DEFAULT_MANUAL_HOLD_HOURS;
  return hours * 3_600_000;
}

export async function restoreOrderStock(tx: Transaction, orderId: number, reason: string): Promise<void> {
  const items = await tx.select().from(orderItems).where(eq(orderItems.orderId, orderId));
  for (const item of items) {
    if (!item.variantId) continue;
    const [restored] = await tx
      .update(productVariants)
      .set({ stockQuantity: sql`${productVariants.stockQuantity} + ${item.quantity}` })
      .where(eq(productVariants.id, item.variantId))
      .returning({ id: productVariants.id, productId: productVariants.productId });
    if (restored) {
      await tx.insert(inventoryLogs).values({
        productId: restored.productId,
        variantId: restored.id,
        changeAmount: item.quantity,
        reason,
      });
    }
  }
}

class OutOfStock extends Error {}

/** Takes stock for every item of an order, or for none of them. */
async function reserveOrderStock(tx: Transaction, orderId: number, reason: string): Promise<boolean> {
  try {
    await tx.transaction(async (savepoint) => {
      const items = await savepoint.select().from(orderItems).where(eq(orderItems.orderId, orderId));
      for (const item of items) {
        if (!item.variantId) throw new OutOfStock();
        const [taken] = await savepoint
          .update(productVariants)
          .set({ stockQuantity: sql`${productVariants.stockQuantity} - ${item.quantity}` })
          .where(and(eq(productVariants.id, item.variantId), gte(productVariants.stockQuantity, item.quantity)))
          .returning({ id: productVariants.id, productId: productVariants.productId });
        if (!taken) throw new OutOfStock();
        await savepoint.insert(inventoryLogs).values({
          productId: taken.productId,
          variantId: taken.id,
          changeAmount: -item.quantity,
          reason,
        });
      }
    });
    return true;
  } catch (err) {
    if (err instanceof OutOfStock) return false;
    throw err;
  }
}

/**
 * Cancels unpaid orders that are still Pending and returns their stock.
 * Razorpay: 30 minutes after checkout. UPI/COD: once untouched for `manualHoldMs`, so an
 * order the shopkeeper reopens gets the full hold again.
 */
export async function releaseUnpaidOrders(
  database: Database,
  manualHoldMs: number | null,
  now = Date.now(),
): Promise<number> {
  const stale = and(
    eq(orders.orderStatus, 'Pending'),
    inArray(orders.paymentStatus, ['pending', 'failed']),
    or(
      and(eq(orders.paymentMethod, 'RAZORPAY'), lt(orders.createdAt, new Date(now - ONLINE_HOLD_MS))),
      manualHoldMs === null
        ? undefined
        : and(inArray(orders.paymentMethod, ['UPI', 'COD']), lt(orders.updatedAt, new Date(now - manualHoldMs))),
    ),
  );

  let released = 0;
  const candidates = await database.select({ id: orders.id }).from(orders).where(stale);
  for (const { id } of candidates) {
    await database.transaction(async (tx) => {
      // Checked again under the lock: a payment or a shopkeeper update may have just landed.
      const [order] = await tx.select().from(orders).where(and(eq(orders.id, id), stale)).for('update');
      if (!order) return;
      const online = order.paymentMethod === 'RAZORPAY';
      await tx
        .update(orders)
        .set({
          orderStatus: 'Cancelled',
          ...(online ? { paymentStatus: 'failed' } : { orderNotes: withNote(EXPIRED_NOTE, order.orderNotes) }),
          updatedAt: new Date(),
        })
        .where(eq(orders.id, id));
      await tx.update(payments).set({ status: PAYMENT_EXPIRED }).where(eq(payments.orderId, id));
      await restoreOrderStock(
        tx,
        id,
        online
          ? 'Expired unpaid Razorpay checkout — stock restored'
          : `Expired unpaid ${order.paymentMethod} order — stock restored`,
      );
      released += 1;
    });
  }
  return released;
}

/**
 * Records money that Razorpay has captured for an order.
 * An order the sweep cancelled is reinstated if every item is still in stock. Otherwise a
 * cancelled order stays cancelled and is flagged ('refund_due') for the shopkeeper.
 */
export async function settleCapturedPayment(
  database: Database,
  orderId: number,
  providerPaymentId: string,
): Promise<'confirmed' | 'refund_due' | 'ignored'> {
  return database.transaction(async (tx) => {
    const [order] = await tx.select().from(orders).where(eq(orders.id, orderId)).for('update');
    if (!order || order.paymentStatus === 'refunded') return 'ignored';

    if (order.paymentStatus === 'paid') {
      // Already settled. Only fill in the payment ID if the shopkeeper marked it paid by hand.
      await tx
        .update(payments)
        .set({ providerPaymentId })
        .where(and(eq(payments.orderId, orderId), eq(payments.providerPaymentId, '')));
      return order.orderStatus === 'Cancelled' ? 'refund_due' : 'confirmed';
    }

    const [payment] = await tx.select().from(payments).where(eq(payments.orderId, orderId));
    let { orderStatus, orderNotes } = order;
    if (orderStatus === 'Pending') {
      orderStatus = 'Confirmed';
    } else if (orderStatus === 'Cancelled') {
      const reinstated =
        payment?.status === PAYMENT_EXPIRED &&
        (await reserveOrderStock(tx, orderId, 'Late payment — cancelled order reinstated'));
      if (reinstated) orderStatus = 'Confirmed';
      else orderNotes = withNote(PAID_AFTER_CANCEL_NOTE, orderNotes);
    }

    await tx
      .update(orders)
      .set({ paymentStatus: 'paid', orderStatus, orderNotes, updatedAt: new Date() })
      .where(eq(orders.id, orderId));
    await tx
      .update(payments)
      .set({ providerPaymentId, signatureVerified: true, status: 'verified' })
      .where(eq(payments.orderId, orderId));
    return orderStatus === 'Cancelled' ? 'refund_due' : 'confirmed';
  });
}

/** Records a failed payment attempt. Paid, refunded and cancelled orders are left as they are. */
export async function recordFailedPayment(
  database: Database,
  orderId: number,
  providerPaymentId?: string,
): Promise<void> {
  await database.transaction(async (tx) => {
    const [order] = await tx
      .update(orders)
      .set({ paymentStatus: 'failed', updatedAt: new Date() })
      .where(
        and(
          eq(orders.id, orderId),
          ne(orders.orderStatus, 'Cancelled'),
          inArray(orders.paymentStatus, ['pending', 'failed']),
        ),
      )
      .returning({ id: orders.id });
    if (!order) return;
    await tx
      .update(payments)
      .set({ status: 'failed', ...(providerPaymentId ? { providerPaymentId } : {}) })
      .where(eq(payments.orderId, orderId));
  });
}
