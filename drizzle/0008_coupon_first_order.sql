ALTER TABLE "coupons" ADD COLUMN IF NOT EXISTS "first_order_only" boolean DEFAULT false NOT NULL;
