import { Client } from 'pg';
import { createPool } from './index.ts';

// Databases set up before the Website Editor lack this column. Adding it is safe to repeat,
// changes no existing data, and older versions of the app ignore it.
const ADD_SITE_CONTENT = `ALTER TABLE shop_settings
  ADD COLUMN IF NOT EXISTS site_content jsonb NOT NULL DEFAULT '{}'::jsonb`;

const CHECK = `SELECT to_regclass('shop_settings') IS NOT NULL AS has_table,
  EXISTS (SELECT 1 FROM pg_attribute
           WHERE attrelid = to_regclass('shop_settings') AND attname = 'site_content'
             AND NOT attisdropped) AS has_column`;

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
    await admin.query(ADD_SITE_CONTENT);
  } finally {
    await admin.end();
  }
}

/** Returns false while the database has no tables yet. */
async function upgrade(): Promise<boolean> {
  const pool = createPool();
  const { rows } = await pool.query(CHECK);
  if (!rows[0].has_table) return false;
  if (rows[0].has_column) return true;
  try {
    await pool.query(ADD_SITE_CONTENT);
  } catch (error) {
    // 42501 = insufficient_privilege
    if ((error as { code?: string }).code !== '42501' || !process.env['SQL_ADMIN_USER']) throw error;
    await addAsAdmin();
  }
  console.log('Database updated: added shop_settings.site_content for the Website Editor.');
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
        'Database update failed. Run drizzle/0004_tough_weapon_omega.sql on the database.',
        error,
      );
    })
    .finally(() => {
      running = null;
    });
  return running;
}
