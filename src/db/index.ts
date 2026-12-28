import 'dotenv/config';
import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import * as schema from './schema.ts';

declare global {
  var _postgresPool: Pool | undefined;
}

export const createPool = () => {
  if (!global._postgresPool) {
    const connectionString = process.env['DATABASE_URL']?.trim();
    const sslEnabled =
      process.env['DB_SSL'] === 'true' ||
      process.env['SQL_SSL'] === 'true' ||
      Boolean(connectionString && /sslmode=(require|verify-full|verify-ca)/i.test(connectionString));

    global._postgresPool = new Pool({
      ...(connectionString
        ? { connectionString }
        : {
            host: process.env['SQL_HOST'],
            user: process.env['SQL_USER'],
            password: process.env['SQL_PASSWORD'],
            database: process.env['SQL_DB_NAME'],
          }),
      max: 10,
      connectionTimeoutMillis: 15000,
      ...(sslEnabled
        ? {
            ssl: {
              rejectUnauthorized: process.env['SQL_SSL_REJECT_UNAUTHORIZED'] !== 'false',
            },
          }
        : {}),
    });

    global._postgresPool.on('error', (err) => {
      console.error('Unexpected error on idle SQL pool client:', err);
    });
  }
  return global._postgresPool;
};

const pool = createPool();
export const db = drizzle(pool, { schema });
