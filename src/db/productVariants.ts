// Saves a product's sizes without cutting the links that point at them.
// A size that still exists keeps its row, so past order lines and the stock history stay linked.
// Only sizes the shopkeeper removed are deleted, and their history is kept (the link is cleared first).
import { eq, inArray } from 'drizzle-orm';
import type { db as appDb } from './index.ts';
import { inventoryLogs, orderItems, productVariants } from './schema.ts';
import { skuPart, type VariantInput } from '../lib/catalogRules.ts';

type Database = typeof appDb;
type Transaction = Parameters<Parameters<Database['transaction']>[0]>[0];

const EDIT_REASON = 'Stock changed in product editor';

export async function syncProductVariants(
  tx: Transaction,
  productId: number,
  inputs: VariantInput[],
): Promise<void> {
  const existing = await tx.select().from(productVariants).where(eq(productVariants.productId, productId));
  const unmatched = [...existing];

  for (const input of inputs) {
    const sku = `AHP-${productId}-${skuPart(input.sizeLabel)}`;
    const index = unmatched.findIndex((v) => v.sizeLabel.trim().toLowerCase() === input.sizeLabel.toLowerCase());

    if (index === -1) {
      const [created] = await tx
        .insert(productVariants)
        .values({
          productId,
          sizeLabel: input.sizeLabel,
          price: input.price,
          compareAtPrice: input.compareAtPrice,
          stockQuantity: input.stockQuantity,
          sku,
        })
        .returning({ id: productVariants.id });
      if (input.stockQuantity > 0) {
        await tx.insert(inventoryLogs).values({
          productId,
          variantId: created.id,
          changeAmount: input.stockQuantity,
          reason: 'Size added with stock',
        });
      }
      continue;
    }

    const [current] = unmatched.splice(index, 1);
    await tx
      .update(productVariants)
      .set({ sizeLabel: input.sizeLabel, price: input.price, compareAtPrice: input.compareAtPrice, sku })
      .where(eq(productVariants.id, current.id));

    // Lock the row, so the stock read here is the stock changed here. A checkout taking the last bottle
    // at the same moment waits for this save to finish, and the history entry matches what really changed.
    const [locked] = await tx
      .select({ stockQuantity: productVariants.stockQuantity })
      .from(productVariants)
      .where(eq(productVariants.id, current.id))
      .for('update');
    const before = locked.stockQuantity;
    // If the editor opened at seenStockQuantity, apply only the shopkeeper's change to it. Saving an
    // unrelated price change then cannot undo orders placed while the editor was open.
    const after =
      input.seenStockQuantity !== null
        ? Math.max(0, before + (input.stockQuantity - input.seenStockQuantity))
        : input.stockQuantity;

    if (after !== before) {
      await tx.update(productVariants).set({ stockQuantity: after }).where(eq(productVariants.id, current.id));
      await tx.insert(inventoryLogs).values({
        productId,
        variantId: current.id,
        changeAmount: after - before,
        reason: EDIT_REASON,
      });
    }
  }

  if (unmatched.length > 0) {
    const removedIds = unmatched.map((v) => v.id);
    await tx.update(inventoryLogs).set({ variantId: null }).where(inArray(inventoryLogs.variantId, removedIds));
    await tx.update(orderItems).set({ variantId: null }).where(inArray(orderItems.variantId, removedIds));
    await tx.delete(productVariants).where(inArray(productVariants.id, removedIds));
  }
}
