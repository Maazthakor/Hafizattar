import { defineConfig } from 'drizzle-kit';
import * as dotenv from 'dotenv';

dotenv.config();

const isGenerateCmd = process.argv.some((arg) => arg === 'generate');

// Prefer direct (non-pooled) Neon connection string for schema migrations.
const directUrl =
  process.env['DATABASE_URL_UNPOOLED']?.trim() || process.env['DATABASE_URL']?.trim();

const sqlHost = process.env['SQL_HOST'] || (isGenerateCmd ? 'localhost' : '');
const sqlDbName = process.env['SQL_DB_NAME'] || (isGenerateCmd ? 'al_hafiz_perfume' : '');
const user = process.env['SQL_ADMIN_USER'] || (isGenerateCmd ? 'postgres' : '');
const password = process.env['SQL_ADMIN_PASSWORD'] || (isGenerateCmd ? '' : '');

if (!isGenerateCmd && !directUrl) {
  if (!sqlHost) throw new Error('DATABASE_URL_UNPOOLED, DATABASE_URL, or SQL_HOST must be set in environment variables.');
  if (!sqlDbName) throw new Error('SQL_DB_NAME must be set in environment variables.');
  if (!user) throw new Error('SQL_ADMIN_USER must be set in environment variables.');
  if (!password) throw new Error('SQL_ADMIN_PASSWORD must be set in environment variables.');
}

const sslEnabled = process.env['DB_SSL'] === 'true' || process.env['SQL_SSL'] === 'true';

export default defineConfig({
  schema: './src/db/schema.ts',
  out: './drizzle',
  dialect: 'postgresql',
  schemaFilter: ['public'],
  dbCredentials: directUrl
    ? { url: directUrl }
    : {
        host: sqlHost,
        user,
        password,
        database: sqlDbName,
        ssl: sslEnabled
          ? { rejectUnauthorized: process.env['SQL_SSL_REJECT_UNAUTHORIZED'] !== 'false' }
          : false,
      },
  verbose: true,
});
