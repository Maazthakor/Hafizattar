ALTER TABLE "orders" ADD COLUMN IF NOT EXISTS "internal_note" text DEFAULT '' NOT NULL;
