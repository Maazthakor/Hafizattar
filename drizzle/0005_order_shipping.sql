ALTER TABLE "shop_settings" ALTER COLUMN "standard_delivery_charge" SET DEFAULT 100;--> statement-breakpoint
ALTER TABLE "shop_settings" ALTER COLUMN "hero_eyebrow" SET DEFAULT '';--> statement-breakpoint
ALTER TABLE "orders" ADD COLUMN IF NOT EXISTS "courier_name" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "orders" ADD COLUMN IF NOT EXISTS "tracking_number" text DEFAULT '' NOT NULL;