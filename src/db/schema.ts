import { relations } from 'drizzle-orm';
import { boolean, integer, jsonb, pgTable, serial, text, timestamp, uniqueIndex } from 'drizzle-orm/pg-core';

export const adminUsers = pgTable('admin_users', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(),
  email: text('email').notNull(),
  displayName: text('display_name').notNull().default('Shopkeeper'),
  role: text('role').notNull().default('shopkeeper'), // 'super_admin' | 'shopkeeper'
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const categories = pgTable('categories', {
  id: serial('id').primaryKey(),
  name: text('name').notNull(),
  slug: text('slug').notNull().unique(),
  description: text('description').notNull().default(''),
  displayOrder: integer('display_order').notNull().default(0),
  isFeatured: boolean('is_featured').notNull().default(false),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const products = pgTable('products', {
  id: serial('id').primaryKey(),
  name: text('name').notNull(),
  slug: text('slug').notNull().unique(),
  description: text('description').notNull(),
  categoryId: integer('category_id').references(() => categories.id, { onDelete: 'set null' }),
  fragranceFamily: text('fragrance_family').notNull().default('Oud'), // Oud | White Musk | Black Musk | Rose | Amber | Floral | Woody | Fresh
  intensity: text('intensity').notNull().default('Balanced'), // Mild | Balanced | Intense
  topNotes: text('top_notes').notNull().default(''),
  middleNotes: text('middle_notes').notNull().default(''),
  baseNotes: text('base_notes').notNull().default(''),
  longevity: text('longevity').notNull().default(''),
  discountPercent: integer('discount_percent').notNull().default(0),
  isFeatured: boolean('is_featured').notNull().default(false),
  isBestSeller: boolean('is_best_seller').notNull().default(false),
  isNewArrival: boolean('is_new_arrival').notNull().default(false),
  isGiftSet: boolean('is_gift_set').notNull().default(false),
  isActive: boolean('is_active').notNull().default(true),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const productImages = pgTable('product_images', {
  id: serial('id').primaryKey(),
  productId: integer('product_id')
    .references(() => products.id, { onDelete: 'cascade' })
    .notNull(),
  url: text('url').notNull(),
  altText: text('alt_text').notNull().default(''),
  sortOrder: integer('sort_order').notNull().default(0),
});

export const productVariants = pgTable('product_variants', {
  id: serial('id').primaryKey(),
  productId: integer('product_id')
    .references(() => products.id, { onDelete: 'cascade' })
    .notNull(),
  sizeLabel: text('size_label').notNull(), // 3ml, 6ml, 12ml, 24ml, or custom
  price: integer('price').notNull(), // INR
  compareAtPrice: integer('compare_at_price'),
  stockQuantity: integer('stock_quantity').notNull().default(20),
  sku: text('sku').notNull().default(''),
});

export const customers = pgTable('customers', {
  id: serial('id').primaryKey(),
  name: text('name').notNull(),
  phone: text('phone').notNull(),
  email: text('email').notNull().default(''),
  address: text('address').notNull().default(''),
  city: text('city').notNull().default(''),
  state: text('state').notNull().default(''),
  pincode: text('pincode').notNull().default(''),
  totalOrders: integer('total_orders').notNull().default(0),
  totalSpent: integer('total_spent').notNull().default(0),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const orders = pgTable('orders', {
  id: serial('id').primaryKey(),
  orderCode: text('order_code').notNull().unique(),
  customerId: integer('customer_id').references(() => customers.id, { onDelete: 'set null' }),
  customerName: text('customer_name').notNull(),
  customerPhone: text('customer_phone').notNull(),
  deliveryAddress: text('delivery_address').notNull(),
  city: text('city').notNull(),
  state: text('state').notNull(),
  pincode: text('pincode').notNull(),
  orderNotes: text('order_notes').notNull().default(''),
  subtotal: integer('subtotal').notNull(),
  deliveryCharge: integer('delivery_charge').notNull().default(0),
  discountAmount: integer('discount_amount').notNull().default(0),
  couponCode: text('coupon_code').notNull().default(''),
  totalAmount: integer('total_amount').notNull(),
  paymentMethod: text('payment_method').notNull().default('COD'), // COD | UPI | RAZORPAY
  paymentStatus: text('payment_status').notNull().default('pending'), // pending | paid | failed | refunded
  orderStatus: text('order_status').notNull().default('Pending'), // Pending | Confirmed | Processing | Shipped | Delivered | Cancelled
  upiReference: text('upi_reference').notNull().default(''),
  courierName: text('courier_name').notNull().default(''),
  trackingNumber: text('tracking_number').notNull().default(''),
  /** Private to the shop: written by the owner in the dashboard, never shown to customers. */
  internalNote: text('internal_note').notNull().default(''),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const orderItems = pgTable('order_items', {
  id: serial('id').primaryKey(),
  orderId: integer('order_id')
    .references(() => orders.id, { onDelete: 'cascade' })
    .notNull(),
  productId: integer('product_id').references(() => products.id, { onDelete: 'set null' }),
  variantId: integer('variant_id').references(() => productVariants.id, { onDelete: 'set null' }),
  productName: text('product_name').notNull(),
  sizeLabel: text('size_label').notNull(),
  unitPrice: integer('unit_price').notNull(),
  quantity: integer('quantity').notNull(),
  lineTotal: integer('line_total').notNull(),
});

export const payments = pgTable('payments', {
  id: serial('id').primaryKey(),
  orderId: integer('order_id')
    .references(() => orders.id, { onDelete: 'cascade' })
    .notNull(),
  provider: text('provider').notNull(), // razorpay | upi | cod
  providerOrderId: text('provider_order_id').notNull().default(''),
  providerPaymentId: text('provider_payment_id').notNull().default(''),
  signatureVerified: boolean('signature_verified').notNull().default(false),
  amount: integer('amount').notNull(),
  status: text('status').notNull().default('created'), // created | verified | failed | refunded | expired (auto-cancelled unpaid)
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const coupons = pgTable('coupons', {
  id: serial('id').primaryKey(),
  code: text('code').notNull().unique(),
  description: text('description').notNull().default(''),
  discountType: text('discount_type').notNull().default('percent'), // percent | flat
  discountValue: integer('discount_value').notNull(),
  minOrderAmount: integer('min_order_amount').notNull().default(0),
  maxDiscount: integer('max_discount').notNull().default(5000),
  usageLimit: integer('usage_limit'),
  usedCount: integer('used_count').notNull().default(0),
  expiresAt: timestamp('expires_at'),
  onePerPhone: boolean('one_per_phone').notNull().default(false),
  /** Only for a customer's first order. Added in migration 0008. */
  firstOrderOnly: boolean('first_order_only').notNull().default(false),
  isActive: boolean('is_active').notNull().default(true),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const abandonedCarts = pgTable('abandoned_carts', {
  id: serial('id').primaryKey(),
  customerName: text('customer_name').notNull().default(''),
  customerPhone: text('customer_phone').notNull(),
  itemsSummary: text('items_summary').notNull().default(''),
  subtotal: integer('subtotal').notNull().default(0),
  status: text('status').notNull().default('open'), // open | recovered | dismissed
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const reviews = pgTable('reviews', {
  id: serial('id').primaryKey(),
  productId: integer('product_id')
    .references(() => products.id, { onDelete: 'cascade' })
    .notNull(),
  authorName: text('author_name').notNull(),
  rating: integer('rating').notNull().default(5),
  comment: text('comment').notNull(),
  isApproved: boolean('is_approved').notNull().default(false),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const communityPosts = pgTable('community_posts', {
  id: serial('id').primaryKey(),
  title: text('title').notNull(),
  body: text('body').notNull(),
  postType: text('post_type').notNull().default('announcement'), // announcement | offer | question | review
  authorName: text('author_name').notNull().default('Al-Hafiz Perfume Atelier'),
  isAdminPost: boolean('is_admin_post').notNull().default(false),
  isApproved: boolean('is_approved').notNull().default(false),
  replyText: text('reply_text').notNull().default(''),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const inventoryLogs = pgTable('inventory_logs', {
  id: serial('id').primaryKey(),
  productId: integer('product_id').references(() => products.id, { onDelete: 'cascade' }),
  variantId: integer('variant_id').references(() => productVariants.id, { onDelete: 'cascade' }),
  changeAmount: integer('change_amount').notNull(),
  reason: text('reason').notNull().default('Manual adjustment'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const shopSettings = pgTable('shop_settings', {
  id: serial('id').primaryKey(),
  shopName: text('shop_name').notNull().default('Al-Hafiz Perfume'),
  tagline: text('tagline').notNull().default('Pure Artisanal Arabic Attars & Aged Oud Oils'),
  whatsappNumber: text('whatsapp_number').notNull().default(''),
  phoneDisplay: text('phone_display').notNull().default(''),
  supportEmail: text('support_email').notNull().default(''),
  address: text('address').notNull().default(''),
  businessHours: text('business_hours').notNull().default(''),
  storeState: text('store_state').notNull().default('Gujarat'),
  sameStateDeliveryDays: text('same_state_delivery_days').notNull().default('2–4'),
  otherStateDeliveryDays: text('other_state_delivery_days').notNull().default('4–7'),
  freeDeliveryThreshold: integer('free_delivery_threshold').notNull().default(0),
  standardDeliveryCharge: integer('standard_delivery_charge').notNull().default(100),
  // Header & navigation labels
  headerNavCollection: text('header_nav_collection').notNull().default('Collection'),
  headerNavFinder: text('header_nav_finder').notNull().default('Fragrance Finder'),
  headerNavGifts: text('header_nav_gifts').notNull().default('Gift Sets'),
  headerNavCommunity: text('header_nav_community').notNull().default('Community'),
  headerNavAdmin: text('header_nav_admin').notNull().default('Shopkeeper'),
  headerBagLabel: text('header_bag_label').notNull().default('Bag'),
  // Hero & promo banner
  heroEyebrow: text('hero_eyebrow').notNull().default(''),
  heroHeadline: text('hero_headline').notNull().default('Pure Aged Oud & Botanical Attars, Distilled Without Compromise'),
  heroSubheadline: text('hero_subheadline').notNull().default('Small-batch alcohol-free perfume oils matured in copper degs and sandalwood vessels. Delivered across India with one-minute guest checkout.'),
  heroCtaText: text('hero_cta_text').notNull().default('Explore Collection'),
  heroSecondaryCtaText: text('hero_secondary_cta_text').notNull().default('Fragrance Finder'),
  heroHighlights: text('hero_highlights').notNull().default('100% Alcohol-Free Oils · 3ml to 24ml Crystal Flacons · One-Minute Guest Checkout'),
  promoBannerText: text('promo_banner_text').notNull().default(''),
  // Footer & social links
  footerDescription: text('footer_description').notNull().default(''),
  footerNewsletterTitle: text('footer_newsletter_title').notNull().default('Private Reserve Batch Alerts'),
  footerNewsletterSubtitle: text('footer_newsletter_subtitle').notNull().default('Receive seasonal Taif rose harvest & aged oud release notes.'),
  footerBottomText: text('footer_bottom_text').notNull().default('Pure Alcohol-Free Attars · Razorpay & UPI Online Checkout'),
  footerCopyrightText: text('footer_copyright_text').notNull().default(''),
  instagramUrl: text('instagram_url').notNull().default(''),
  facebookUrl: text('facebook_url').notNull().default(''),
  youtubeUrl: text('youtube_url').notNull().default(''),
  // Why Al-Hafiz strip (admin-editable; no hardcoded claims)
  whyPoint1Title: text('why_point_1_title').notNull().default(''),
  whyPoint1Body: text('why_point_1_body').notNull().default(''),
  whyPoint2Title: text('why_point_2_title').notNull().default(''),
  whyPoint2Body: text('why_point_2_body').notNull().default(''),
  whyPoint3Title: text('why_point_3_title').notNull().default(''),
  whyPoint3Body: text('why_point_3_body').notNull().default(''),
  // About page (admin-editable)
  aboutTitle: text('about_title').notNull().default(''),
  aboutBody: text('about_body').notNull().default(''),
  aboutLocation: text('about_location').notNull().default(''),
  aboutImageUrl: text('about_image_url').notNull().default(''),
  // Payments
  upiId: text('upi_id').notNull().default(''),
  upiQrImageUrl: text('upi_qr_image_url').notNull().default(''),
  razorpayEnabled: boolean('razorpay_enabled').notNull().default(true),
  codEnabled: boolean('cod_enabled').notNull().default(false),
  newsletterSubscribersCount: integer('newsletter_subscribers_count').notNull().default(0),
  // Website Editor words, photos and links (see src/lib/siteContent.ts)
  siteContent: jsonb('site_content').$type<Record<string, unknown>>().notNull().default({}),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const conciergeFaqs = pgTable('concierge_faqs', {
  id: serial('id').primaryKey(),
  keywords: text('keywords').notNull(), // comma-separated keywords in EN/HI/Hinglish/GU
  answerEn: text('answer_en').notNull(),
  answerHi: text('answer_hi').notNull().default(''),
  answerGu: text('answer_gu').notNull().default(''),
  sortOrder: integer('sort_order').notNull().default(0),
  isActive: boolean('is_active').notNull().default(true),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const newsletterSubscribers = pgTable('newsletter_subscribers', {
  id: serial('id').primaryKey(),
  email: text('email').notNull().unique(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// Record of staff changes in the shopkeeper area. Written by the server only.
export const adminActivity = pgTable('admin_activity', {
  id: serial('id').primaryKey(),
  actor: text('actor').notNull().default(''), // the admin username that made the change
  action: text('action').notNull(), // for example order.status or coupon.create
  summary: text('summary').notNull().default(''), // plain text, never a secret
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// Customers who asked to hear when a sold-out size is back. One row per size and phone number.
export const stockAlerts = pgTable(
  'stock_alerts',
  {
    id: serial('id').primaryKey(),
    productId: integer('product_id')
      .references(() => products.id, { onDelete: 'cascade' })
      .notNull(),
    variantId: integer('variant_id')
      .references(() => productVariants.id, { onDelete: 'cascade' })
      .notNull(),
    customerName: text('customer_name').notNull().default(''),
    customerPhone: text('customer_phone').notNull(),
    status: text('status').notNull().default('waiting'), // waiting | notified | dismissed
    createdAt: timestamp('created_at').defaultNow().notNull(),
    notifiedAt: timestamp('notified_at'),
  },
  (table) => [uniqueIndex('stock_alerts_variant_phone_idx').on(table.variantId, table.customerPhone)],
);

// Wholesale, gifting and general enquiries sent from the website.
export const enquiries = pgTable('enquiries', {
  id: serial('id').primaryKey(),
  kind: text('kind').notNull().default('wholesale'), // wholesale | gifting | general
  name: text('name').notNull(),
  phone: text('phone').notNull(),
  city: text('city').notNull().default(''),
  message: text('message').notNull().default(''),
  status: text('status').notNull().default('new'), // new | contacted | closed
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// Drizzle Relations
export const categoriesRelations = relations(categories, ({ many }) => ({
  products: many(products),
}));

export const productsRelations = relations(products, ({ one, many }) => ({
  category: one(categories, {
    fields: [products.categoryId],
    references: [categories.id],
  }),
  images: many(productImages),
  variants: many(productVariants),
  reviews: many(reviews),
}));

export const productImagesRelations = relations(productImages, ({ one }) => ({
  product: one(products, {
    fields: [productImages.productId],
    references: [products.id],
  }),
}));

export const productVariantsRelations = relations(productVariants, ({ one }) => ({
  product: one(products, {
    fields: [productVariants.productId],
    references: [products.id],
  }),
}));

export const reviewsRelations = relations(reviews, ({ one }) => ({
  product: one(products, {
    fields: [reviews.productId],
    references: [products.id],
  }),
}));

export const ordersRelations = relations(orders, ({ one, many }) => ({
  customer: one(customers, {
    fields: [orders.customerId],
    references: [customers.id],
  }),
  items: many(orderItems),
  payments: many(payments),
}));

export const orderItemsRelations = relations(orderItems, ({ one }) => ({
  order: one(orders, {
    fields: [orderItems.orderId],
    references: [orders.id],
  }),
}));

export const paymentsRelations = relations(payments, ({ one }) => ({
  order: one(orders, {
    fields: [payments.orderId],
    references: [orders.id],
  }),
}));
