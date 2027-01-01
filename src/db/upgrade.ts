import { Client } from 'pg';
import { createPool } from './index.ts';

// Databases set up before the Website Editor, the courier fields and the store-operations tables lack
// these. Each statement is safe to repeat, changes no existing data, and older versions of the app ignore it.
const ADD_SITE_CONTENT = `ALTER TABLE shop_settings
  ADD COLUMN IF NOT EXISTS site_content jsonb NOT NULL DEFAULT '{}'::jsonb`;

const ADD_ORDER_SHIPPING = `ALTER TABLE orders
  ADD COLUMN IF NOT EXISTS courier_name text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS tracking_number text NOT NULL DEFAULT ''`;

const ADD_ORDER_INTERNAL_NOTE = `ALTER TABLE orders
  ADD COLUMN IF NOT EXISTS internal_note text NOT NULL DEFAULT ''`;

// IF EXISTS: a database that somehow has no coupons table must not stop the other upgrades.
const ADD_COUPON_FIRST_ORDER = `ALTER TABLE IF EXISTS coupons
  ADD COLUMN IF NOT EXISTS first_order_only boolean NOT NULL DEFAULT false`;

const CREATE_ADMIN_ACTIVITY = `CREATE TABLE IF NOT EXISTS admin_activity (
  id serial PRIMARY KEY,
  actor text NOT NULL DEFAULT '',
  action text NOT NULL,
  summary text NOT NULL DEFAULT '',
  created_at timestamp DEFAULT now() NOT NULL
)`;

// The constraint names match drizzle/0006_store_ops.sql, so the guard and the migration build the same table.
const CREATE_STOCK_ALERTS = `CREATE TABLE IF NOT EXISTS stock_alerts (
  id serial PRIMARY KEY,
  product_id integer NOT NULL,
  variant_id integer NOT NULL,
  customer_name text NOT NULL DEFAULT '',
  customer_phone text NOT NULL,
  status text NOT NULL DEFAULT 'waiting',
  created_at timestamp DEFAULT now() NOT NULL,
  notified_at timestamp,
  CONSTRAINT stock_alerts_product_id_products_id_fk FOREIGN KEY (product_id)
    REFERENCES products(id) ON DELETE CASCADE,
  CONSTRAINT stock_alerts_variant_id_product_variants_id_fk FOREIGN KEY (variant_id)
    REFERENCES product_variants(id) ON DELETE CASCADE
)`;

const INDEX_STOCK_ALERTS = `CREATE UNIQUE INDEX IF NOT EXISTS stock_alerts_variant_phone_idx
  ON stock_alerts (variant_id, customer_phone)`;

const CREATE_ENQUIRIES = `CREATE TABLE IF NOT EXISTS enquiries (
  id serial PRIMARY KEY,
  kind text NOT NULL DEFAULT 'wholesale',
  name text NOT NULL,
  phone text NOT NULL,
  city text NOT NULL DEFAULT '',
  message text NOT NULL DEFAULT '',
  status text NOT NULL DEFAULT 'new',
  created_at timestamp DEFAULT now() NOT NULL,
  updated_at timestamp DEFAULT now() NOT NULL
)`;

const UPGRADES = [
  ADD_SITE_CONTENT,
  ADD_ORDER_SHIPPING,
  ADD_ORDER_INTERNAL_NOTE,
  ADD_COUPON_FIRST_ORDER,
  CREATE_ADMIN_ACTIVITY,
  CREATE_STOCK_ALERTS,
  INDEX_STOCK_ALERTS,
  CREATE_ENQUIRIES,
];

const CHECK = `SELECT to_regclass('shop_settings') IS NOT NULL AS has_table,
  EXISTS (SELECT 1 FROM pg_attribute
           WHERE attrelid = to_regclass('shop_settings') AND attname = 'site_content'
             AND NOT attisdropped) AS has_column,
  (SELECT count(*) FROM pg_attribute
    WHERE attrelid = to_regclass('orders') AND attname IN ('courier_name', 'tracking_number')
      AND NOT attisdropped) = 2 AS has_shipping,
  (SELECT count(*) FROM pg_attribute
    WHERE attrelid = to_regclass('orders') AND attname = 'internal_note'
      AND NOT attisdropped) = 1 AS has_note,
  (SELECT count(*) FROM pg_attribute
    WHERE attrelid = to_regclass('coupons') AND attname = 'first_order_only'
      AND NOT attisdropped) = 1 AS has_first_order,
  (to_regclass('admin_activity') IS NOT NULL AND to_regclass('stock_alerts') IS NOT NULL
    AND to_regclass('enquiries') IS NOT NULL) AS has_ops`;

/** Where the app's own login may not change tables, the setup login used for migrations can. */
async function addAsAdmin() {
  const useSsl = process.env['DB_SSL'] === 'true' || process.env['SQL_SSL'] === 'true';
  const admin = new Client({
    host: process.env['SQL_HOST'],
    user: process.env['SQL_ADMIN_USER'],
    password: process.env['SQL_ADMIN_PASSWORD'],
    database: process.env['SQL_DB_NAME'],
    connectionTimeoutMillis: 15000,
    ...(useSsl
      ? { ssl: { rejectUnauthorized: process.env['SQL_SSL_REJECT_UNAUTHORIZED'] !== 'false' } }
      : {}),
  });
  await admin.connect();
  try {
    for (const statement of UPGRADES) await admin.query(statement);
  } finally {
    await admin.end();
  }
}

/** Returns false while the database has no tables yet. */
async function upgrade(): Promise<boolean> {
  const pool = createPool();
  const { rows } = await pool.query(CHECK);
  if (!rows[0].has_table) return false;
  if (rows[0].has_column && rows[0].has_shipping && rows[0].has_note && rows[0].has_first_order && rows[0].has_ops) {
    return true;
  }
  try {
    for (const statement of UPGRADES) await pool.query(statement);
  } catch (error) {
    // 42501 = insufficient_privilege
    if ((error as { code?: string }).code !== '42501' || !process.env['SQL_ADMIN_USER']) throw error;
    await addAsAdmin();
  }
  console.log('Database updated: added the Website Editor, order courier and private-note fields, and store-operation tables.');
  return true;
}

let upToDate = false;
let running: Promise<void> | null = null;
let retryAt = 0;

/** Never throws. A change that cannot be made is logged and tried again half a minute later. */
export function ensureSchemaUpgrades(): Promise<void> {
  if (upToDate || (!running && Date.now() < retryAt)) return Promise.resolve();
  running ??= upgrade()
    .then((done) => {
      upToDate = done;
    })
    .catch((error) => {
      retryAt = Date.now() + 30_000;
      console.error(
        'Database update failed. Run drizzle/0004_tough_weapon_omega.sql, drizzle/0005_order_shipping.sql, drizzle/0006_store_ops.sql, drizzle/0007_order_internal_note.sql and drizzle/0008_coupon_first_order.sql on the database.',
        error,
      );
    })
    .finally(() => {
      running = null;
    });
  return running;
}
