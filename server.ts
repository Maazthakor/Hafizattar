import crypto from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import express, { type Request, type Response } from 'express';
import Razorpay from 'razorpay';
import { and, asc, desc, eq, gte, inArray, lt, sql } from 'drizzle-orm';
import { db } from './src/db/index.ts';
import {
  abandonedCarts,
  adminUsers,
  categories,
  communityPosts,
  coupons,
  customers,
  inventoryLogs,
  newsletterSubscribers,
  orderItems,
  orders,
  payments,
  productImages,
  productVariants,
  products,
  reviews,
  shopSettings,
} from './src/db/schema.ts';
import { ensureSeeded } from './src/db/seed.ts';
import {
  draftCommunityReply,
  suggestAttarFromPhotoAndNotes,
  transcribeShopkeeperVoice,
  translateProductCopy,
} from './src/lib/gemini.ts';
import { calculateOrderTotals, evaluateCouponDiscount } from './src/lib/storeLogic.ts';
import { requireAuth, type AuthRequest } from './src/middleware/auth.ts';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const OWNER_EMAIL = 'thakormaaz9@gmail.com';
const ALLOWED_ORDER_STATUSES = [
  'Pending',
  'Confirmed',
  'Processing',
  'Shipped',
  'Delivered',
  'Cancelled',
] as const;

function slugify(input: string): string {
  return (
    input
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 70) || `attar-${Date.now()}`
  );
}

const EPHEMERAL_PAYMENT_SECRET = crypto.randomBytes(32).toString('hex');
function getPaymentSigningSecret(): string {
  return process.env.PAYMENT_SIGNING_SECRET || process.env.RAZORPAY_KEY_SECRET || EPHEMERAL_PAYMENT_SECRET;
}
if (process.env.NODE_ENV === 'production' && !process.env.PAYMENT_SIGNING_SECRET && !process.env.RAZORPAY_KEY_SECRET) {
  console.warn(
    'Warning: PAYMENT_SIGNING_SECRET is not set. Checkout payment tokens will reset on every server restart.',
  );
}

function signPaymentToken(orderCode: string, totalAmount: number): string {
  const exp = Date.now() + 30 * 60 * 1000; // 30 minutes
  const payload = `${orderCode}.${totalAmount}.${exp}`;
  const sig = crypto
    .createHmac('sha256', getPaymentSigningSecret())
    .update(payload)
    .digest('hex');
  return `${exp}.${sig}`;
}

function verifyPaymentToken(token: string, orderCode: string, totalAmount: number): boolean {
  const parts = token.split('.');
  if (parts.length !== 2) return false;
  const [expStr, providedSig] = parts;
  const exp = Number(expStr);
  if (!Number.isFinite(exp) || Date.now() > exp || !providedSig) return false;

  const expectedSig = crypto
    .createHmac('sha256', getPaymentSigningSecret())
    .update(`${orderCode}.${totalAmount}.${expStr}`)
    .digest('hex');

  const a = Buffer.from(providedSig, 'utf8');
  const b = Buffer.from(expectedSig, 'utf8');
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

function generateOrderCode(): string {
  const suffix = crypto.randomBytes(3).toString('hex').toUpperCase();
  const num = crypto.randomInt(100, 999);
  return `AHP-${num}${suffix}`;
}

async function getHydratedProducts(
  includeInactive = false,
  preloadedCats?: Array<typeof categories.$inferSelect>,
) {
  const [allCats, prods, imgs, vars, revs] = await Promise.all([
    preloadedCats
      ? Promise.resolve(preloadedCats)
      : db.select().from(categories).orderBy(asc(categories.displayOrder), asc(categories.id)),
    includeInactive
      ? db.select().from(products).orderBy(desc(products.id))
      : db.select().from(products).where(eq(products.isActive, true)).orderBy(desc(products.id)),
    db.select().from(productImages).orderBy(asc(productImages.sortOrder), asc(productImages.id)),
    db.select().from(productVariants).orderBy(asc(productVariants.price), asc(productVariants.id)),
    db
      .select()
      .from(reviews)
      .where(eq(reviews.isApproved, true))
      .orderBy(desc(reviews.createdAt)),
  ]);

  const catNameById = new Map(allCats.map((c) => [c.id, c.name]));
  const imgsByProduct = new Map<number, typeof imgs>();
  for (const img of imgs) {
    const list = imgsByProduct.get(img.productId);
    if (list) list.push(img);
    else imgsByProduct.set(img.productId, [img]);
  }
  const varsByProduct = new Map<number, typeof vars>();
  for (const v of vars) {
    const list = varsByProduct.get(v.productId);
    if (list) list.push(v);
    else varsByProduct.set(v.productId, [v]);
  }
  const revsByProduct = new Map<number, Array<Omit<typeof revs[number], 'createdAt'> & { createdAt: string }>>();
  for (const r of revs) {
    const mapped = { ...r, createdAt: r.createdAt.toISOString() };
    const list = revsByProduct.get(r.productId);
    if (list) list.push(mapped);
    else revsByProduct.set(r.productId, [mapped]);
  }

  return prods.map((p) => ({
    ...p,
    categoryName: (p.categoryId ? catNameById.get(p.categoryId) : undefined) ?? 'Attar',
    images: imgsByProduct.get(p.id) ?? [],
    variants: varsByProduct.get(p.id) ?? [],
    reviews: revsByProduct.get(p.id) ?? [],
  }));
}

async function resolveAdminUser(req: AuthRequest) {
  const uid = req.user!.uid;
  const email = (req.user!.email ?? '').toLowerCase();
  const displayName = (req.user!.name as string | undefined) || email.split('@')[0] || 'Shopkeeper';

  const existingByUid = await db.select().from(adminUsers).where(eq(adminUsers.uid, uid));
  if (existingByUid.length > 0) {
    return existingByUid[0];
  }

  // Check if email was pre-authorized by Super Admin or matches store owner
  const existingByEmail = await db.select().from(adminUsers).where(eq(adminUsers.email, email));
  if (existingByEmail.length > 0) {
    const [updated] = await db
      .update(adminUsers)
      .set({ uid, displayName })
      .where(eq(adminUsers.id, existingByEmail[0].id))
      .returning();
    return updated;
  }

  // Only the verified store owner email may auto-bootstrap as Super Admin
  if (email === OWNER_EMAIL && req.user!.email_verified !== false) {
    const [created] = await db
      .insert(adminUsers)
      .values({
        uid,
        email,
        displayName,
        role: 'super_admin',
      })
      .onConflictDoUpdate({
        target: adminUsers.uid,
        set: { email, displayName },
      })
      .returning();
    return created;
  }

  return null;
}

const requireAdmin = async (req: AuthRequest, res: Response, next: express.NextFunction) => {
  try {
    const admin = await resolveAdminUser(req);
    if (!admin) {
      res.status(403).json({
        error: 'This Google account is not authorized as a shopkeeper admin. Ask the store owner to add your email in Store Settings.',
      });
      return;
    }
    (req as AuthRequest & { adminUser?: typeof admin }).adminUser = admin;
    next();
  } catch (err) {
    console.error('Admin verification error:', err);
    res.status(500).json({ error: 'Unable to verify admin privileges.' });
  }
};

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);

  // Defensive security headers (iframe-compatible)
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(self), geolocation=()');
    next();
  });

  // Per-route in-memory rate limiting with periodic cleanup of expired entries
  const rateBuckets = new Map<string, { count: number; resetAt: number }>();
  const rateSweepTimer = setInterval(() => {
    const now = Date.now();
    for (const [key, entry] of rateBuckets.entries()) {
      if (entry.resetAt < now) rateBuckets.delete(key);
    }
  }, 5 * 60_000);
  rateSweepTimer.unref();

  const rateLimit =
    (bucketName: string, maxPerMin: number) =>
    (req: Request, res: Response, next: express.NextFunction) => {
      const ip = req.ip || 'unknown';
      const key = `${bucketName}:${ip}`;
      const now = Date.now();
      const bucket = rateBuckets.get(key);
      if (!bucket || bucket.resetAt < now) {
        rateBuckets.set(key, { count: 1, resetAt: now + 60_000 });
        next();
        return;
      }
      if (bucket.count >= maxPerMin) {
        res.status(429).json({ error: 'Too many requests. Please wait a moment and try again.' });
        return;
      }
      bucket.count += 1;
      next();
    };

  // Helper to restore stock for cancelled or expired orders inside a transaction
  async function restoreOrderStock(
    tx: Parameters<Parameters<typeof db.transaction>[0]>[0],
    orderId: number,
    reason: string,
  ) {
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

  // Periodically cancel abandoned unpaid Razorpay checkouts (> 35 min old) and restore reserved stock
  const releaseAbandonedOrders = async () => {
    try {
      const cutoff = new Date(Date.now() - 35 * 60_000);
      const stale = await db
        .select({ id: orders.id })
        .from(orders)
        .where(
          and(
            eq(orders.paymentMethod, 'RAZORPAY'),
            eq(orders.orderStatus, 'Pending'),
            inArray(orders.paymentStatus, ['pending', 'failed']),
            lt(orders.createdAt, cutoff),
          ),
        );
      for (const s of stale) {
        await db.transaction(async (tx) => {
          const [cancelled] = await tx
            .update(orders)
            .set({ orderStatus: 'Cancelled', paymentStatus: 'failed', updatedAt: new Date() })
            .where(
              and(
                eq(orders.id, s.id),
                eq(orders.orderStatus, 'Pending'),
                inArray(orders.paymentStatus, ['pending', 'failed']),
              ),
            )
            .returning({ id: orders.id });
          if (cancelled) {
            await tx.update(payments).set({ status: 'failed' }).where(eq(payments.orderId, cancelled.id));
            await restoreOrderStock(tx, cancelled.id, 'Expired unpaid Razorpay checkout — stock restored');
          }
        });
      }
    } catch (err) {
      console.error('Abandoned order cleanup error:', err);
    }
  };
  const cleanupTimer = setInterval(releaseAbandonedOrders, 10 * 60_000);
  cleanupTimer.unref();

  // Razorpay Webhook (must receive raw request body before express.json)
  app.post(
    '/api/payments/razorpay/webhook',
    rateLimit('rzp-webhook', 300),
    express.raw({ type: 'application/json', limit: '1mb' }),
    async (req, res) => {
      try {
        const webhookSecret = process.env.RAZORPAY_WEBHOOK_SECRET;
        if (!webhookSecret) {
          res.status(503).json({ error: 'Webhook secret not configured.' });
          return;
        }
        const signature = String(req.headers['x-razorpay-signature'] ?? '').trim();
        if (!signature || !Buffer.isBuffer(req.body)) {
          res.status(400).json({ error: 'Invalid webhook payload or signature.' });
          return;
        }
        const expected = crypto
          .createHmac('sha256', webhookSecret)
          .update(req.body)
          .digest('hex');

        const sigBuf = Buffer.from(signature, 'utf8');
        const expBuf = Buffer.from(expected, 'utf8');
        if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
          res.status(401).json({ error: 'Invalid webhook signature.' });
          return;
        }

        const event = JSON.parse(req.body.toString('utf8')) as {
          event?: string;
          payload?: {
            payment?: {
              entity?: {
                id?: string;
                order_id?: string;
                amount?: number;
                currency?: string;
                status?: string;
              };
            };
            refund?: {
              entity?: {
                payment_id?: string;
              };
            };
          };
        };

        if (event.event === 'refund.processed') {
          const refundPaymentId = event.payload?.refund?.entity?.payment_id;
          if (refundPaymentId) {
            const [payRow] = await db
              .select()
              .from(payments)
              .where(eq(payments.providerPaymentId, refundPaymentId));
            if (payRow) {
              await db.transaction(async (tx) => {
                await tx
                  .update(orders)
                  .set({ paymentStatus: 'refunded', updatedAt: new Date() })
                  .where(eq(orders.id, payRow.orderId));
                await tx
                  .update(payments)
                  .set({ status: 'refunded' })
                  .where(eq(payments.id, payRow.id));
              });
            }
          }
          res.json({ received: true });
          return;
        }

        const paymentEntity = event.payload?.payment?.entity;
        if (!paymentEntity?.order_id || !paymentEntity?.id) {
          res.json({ received: true });
          return;
        }

        const [payRow] = await db
          .select()
          .from(payments)
          .where(eq(payments.providerOrderId, paymentEntity.order_id));

        if (!payRow) {
          res.json({ received: true });
          return;
        }

        const [ord] = await db.select().from(orders).where(eq(orders.id, payRow.orderId));
        if (!ord) {
          res.json({ received: true });
          return;
        }

        if (event.event === 'payment.captured' || event.event === 'order.paid') {
          const expectedPaise = Math.round(ord.totalAmount * 100);
          if (
            Number(paymentEntity.amount) === expectedPaise &&
            paymentEntity.currency === 'INR'
          ) {
            await db.transaction(async (tx) => {
              await tx
                .update(orders)
                .set({
                  paymentStatus: 'paid',
                  orderStatus: ord.orderStatus === 'Pending' ? 'Confirmed' : ord.orderStatus,
                  updatedAt: new Date(),
                })
                .where(eq(orders.id, ord.id));

              await tx
                .update(payments)
                .set({
                  providerPaymentId: paymentEntity.id!,
                  signatureVerified: true,
                  status: 'verified',
                })
                .where(eq(payments.orderId, ord.id));
            });
          }
        } else if (event.event === 'payment.failed' && ord.paymentStatus !== 'paid') {
          await db.transaction(async (tx) => {
            await tx
              .update(orders)
              .set({ paymentStatus: 'failed', updatedAt: new Date() })
              .where(eq(orders.id, ord.id));
            await tx
              .update(payments)
              .set({ providerPaymentId: paymentEntity.id!, status: 'failed' })
              .where(eq(payments.orderId, ord.id));
          });
        }

        res.json({ received: true });
      } catch (error) {
        console.error('Razorpay webhook error:', error);
        res.status(500).json({ error: 'Webhook processing failed.' });
      }
    },
  );

  app.use(express.json({ limit: '15mb' }));

  // SEO: Sitemap & Robots.txt
  app.get('/robots.txt', (_req, res) => {
    const appUrl = process.env.APP_URL || '';
    res.type('text/plain').send(
      `User-agent: *\nAllow: /\nDisallow: /api/admin/\n${appUrl ? `Sitemap: ${appUrl}/sitemap.xml\n` : ''}`,
    );
  });

  app.get('/sitemap.xml', async (_req, res) => {
    try {
      await ensureSeeded();
      const escapeXml = (s: string) =>
        s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
      const base = escapeXml((process.env.APP_URL || 'https://alhafizperfume.in').replace(/\/$/, ''));
      const prods = await db.select({ slug: products.slug, updatedAt: products.updatedAt }).from(products).where(eq(products.isActive, true));
      const urls = [
        `<url><loc>${base}/</loc><changefreq>daily</changefreq><priority>1.0</priority></url>`,
        ...prods.map(
          (p) =>
            `<url><loc>${base}/?product=${encodeURIComponent(p.slug)}</loc><lastmod>${p.updatedAt.toISOString().split('T')[0]}</lastmod><priority>0.8</priority></url>`,
        ),
      ].join('');
      res.type('application/xml').send(`<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${urls}</urlset>`);
    } catch {
      res.status(500).send('');
    }
  });

  // Short-lived in-memory storefront cache (30s TTL, cleared on writes)
  let storefrontCache: { payload: Record<string, unknown>; expiresAt: number } | null = null;
  const invalidateStorefrontCache = () => {
    storefrontCache = null;
  };
  app.use('/api/admin', (req, res, next) => {
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      res.on('finish', () => {
        if (res.statusCode >= 200 && res.statusCode < 300) invalidateStorefrontCache();
      });
    }
    next();
  });

  // Public Storefront Bootstrap (parallel DB queries + 30s cache for fast load)
  app.get('/api/storefront', async (_req, res) => {
    try {
      const now = Date.now();
      if (storefrontCache && storefrontCache.expiresAt > now) {
        res.setHeader('Cache-Control', 'public, max-age=30, stale-while-revalidate=60');
        res.json(storefrontCache.payload);
        return;
      }

      await ensureSeeded();
      const [settingsRows, allCats, activeCoupons, posts] = await Promise.all([
        db.select().from(shopSettings).limit(1),
        db.select().from(categories).orderBy(asc(categories.displayOrder), asc(categories.id)),
        db.select().from(coupons).where(eq(coupons.isActive, true)).orderBy(asc(coupons.id)),
        db
          .select()
          .from(communityPosts)
          .where(eq(communityPosts.isApproved, true))
          .orderBy(desc(communityPosts.createdAt)),
      ]);
      const hydratedProducts = await getHydratedProducts(false, allCats);

      const payload = {
        settings: settingsRows[0],
        categories: allCats,
        products: hydratedProducts,
        coupons: activeCoupons,
        communityPosts: posts.map((p) => ({ ...p, createdAt: p.createdAt.toISOString() })),
        razorpayConfigured: Boolean(process.env.RAZORPAY_KEY_ID && process.env.RAZORPAY_KEY_SECRET),
      };
      storefrontCache = { payload, expiresAt: now + 30_000 };

      res.setHeader('Cache-Control', 'public, max-age=30, stale-while-revalidate=60');
      res.json(payload);
    } catch (error) {
      console.error('Failed to load storefront:', error);
      res.status(500).json({ error: 'Unable to load storefront catalog. Please refresh.' });
    }
  });

  // Early Abandoned-Cart Capture (for WhatsApp recovery of incomplete checkouts)
  app.post('/api/cart/capture', rateLimit('cart-capture', 20), async (req, res) => {
    try {
      const rawPhone = String(req.body?.customerPhone ?? '').replace(/\D/g, '');
      if (rawPhone.length < 10 || rawPhone.length > 15) {
        res.status(400).json({ error: 'Valid mobile number required.' });
        return;
      }
      const customerName = String(req.body?.customerName ?? '').trim().slice(0, 80);
      const itemsSummary = String(req.body?.itemsSummary ?? '').trim().slice(0, 500);
      const subtotal = Math.max(0, Math.round(Number(req.body?.subtotal) || 0));
      if (!itemsSummary || subtotal <= 0) {
        res.status(400).json({ error: 'Cart summary required.' });
        return;
      }

      const [existing] = await db
        .select()
        .from(abandonedCarts)
        .where(and(eq(abandonedCarts.customerPhone, rawPhone), eq(abandonedCarts.status, 'open')))
        .limit(1);

      if (existing) {
        await db
          .update(abandonedCarts)
          .set({
            customerName: customerName || existing.customerName,
            itemsSummary,
            subtotal,
            updatedAt: new Date(),
          })
          .where(eq(abandonedCarts.id, existing.id));
      } else {
        await db.insert(abandonedCarts).values({
          customerName,
          customerPhone: rawPhone,
          itemsSummary,
          subtotal,
          status: 'open',
        });
      }

      res.json({ captured: true });
    } catch (error) {
      console.error('Cart capture error:', error);
      res.status(500).json({ error: 'Unable to save cart.' });
    }
  });

  // Validate Coupon (checks active state, expiry, usage cap, min order, and optional one-per-phone)
  app.post('/api/coupons/validate', rateLimit('coupons-validate', 30), async (req, res) => {
    try {
      const code = String(req.body?.code ?? '').trim().toUpperCase();
      const subtotal = Math.max(0, Number(req.body?.subtotal ?? 0));
      const phoneDigits = String(req.body?.customerPhone ?? '').replace(/\D/g, '').slice(-10);
      if (!code) {
        res.status(400).json({ error: 'Please enter a coupon code.' });
        return;
      }

      const [coupon] = await db.select().from(coupons).where(eq(coupons.code, code));
      if (!coupon) {
        res.status(404).json({ error: 'This coupon code is invalid or inactive.' });
        return;
      }

      const check = evaluateCouponDiscount(coupon, subtotal);
      if (!check.valid) {
        res.status(400).json({ error: check.error });
        return;
      }

      if (coupon.onePerPhone && phoneDigits.length === 10) {
        const prior = await db
          .select({ id: orders.id, customerPhone: orders.customerPhone })
          .from(orders)
          .where(eq(orders.couponCode, coupon.code));
        const usedByPhone = prior.some(
          (o) =>
            o.customerPhone.replace(/\D/g, '').slice(-10) === phoneDigits,
        );
        if (usedByPhone) {
          res.status(400).json({ error: `Coupon ${coupon.code} can only be used once per mobile number.` });
          return;
        }
      }

      res.json({
        valid: true,
        code: coupon.code,
        discountAmount: check.discountAmount,
        description: coupon.description,
      });
    } catch (error) {
      console.error('Coupon validation error:', error);
      res.status(500).json({ error: 'Unable to validate coupon right now.' });
    }
  });

  // Guest Checkout (Server-side pricing & atomic stock decrement)
  app.post('/api/orders', rateLimit('orders-create', 20), async (req, res) => {
    try {
      await ensureSeeded();
      const body = req.body ?? {};
      const customerName = String(body.customerName ?? '').trim();
      const customerPhone = String(body.customerPhone ?? '').trim();
      const deliveryAddress = String(body.deliveryAddress ?? '').trim();
      const city = String(body.city ?? '').trim();
      const state = String(body.state ?? '').trim();
      const pincode = String(body.pincode ?? '').trim();
      const orderNotes = String(body.orderNotes ?? '').trim().slice(0, 500);
      const paymentMethodRaw = String(body.paymentMethod ?? 'RAZORPAY').toUpperCase();
      const paymentMethod =
        paymentMethodRaw === 'UPI' || paymentMethodRaw === 'RAZORPAY' || paymentMethodRaw === 'COD'
          ? paymentMethodRaw
          : 'RAZORPAY';
      const upiReference = String(body.upiReference ?? '').trim().slice(0, 120);
      const couponCodeInput = String(body.couponCode ?? '').trim().toUpperCase();
      const rawItems = Array.isArray(body.items) ? body.items : [];

      if (!customerName || !deliveryAddress || !city || !state) {
        res.status(400).json({ error: 'Please complete your name, address, city, and state.' });
        return;
      }
      const phoneDigits = customerPhone.replace(/\D/g, '');
      if (phoneDigits.length < 10 || phoneDigits.length > 15) {
        res.status(400).json({ error: 'Please enter a valid 10-digit mobile number.' });
        return;
      }
      if (!/^\d{6}$/.test(pincode)) {
        res.status(400).json({ error: 'Please enter a valid 6-digit delivery pincode.' });
        return;
      }
      if (upiReference && !/^[A-Za-z0-9._-]{6,40}$/.test(upiReference)) {
        res.status(400).json({ error: 'Please enter a valid UPI transaction / UTR reference (6-40 characters).' });
        return;
      }
      if (rawItems.length === 0 || rawItems.length > 50) {
        res.status(400).json({ error: 'Your shopping bag is empty or exceeds the item limit.' });
        return;
      }

      // Deduplicate variant quantities so duplicate line entries cannot bypass stock validation
      const requestedByVariant = new Map<number, number>();
      for (const reqItem of rawItems) {
        const variantId = Number(reqItem?.variantId);
        const qty = Math.floor(Number(reqItem?.quantity));
        if (!Number.isInteger(variantId) || variantId <= 0 || !Number.isInteger(qty) || qty <= 0 || qty > 50) {
          res.status(400).json({ error: 'Invalid item or quantity in shopping bag.' });
          return;
        }
        const totalQty = (requestedByVariant.get(variantId) ?? 0) + qty;
        if (totalQty > 50) {
          res.status(400).json({ error: 'Maximum quantity of 50 per flacon size exceeded.' });
          return;
        }
        requestedByVariant.set(variantId, totalQty);
      }

      const [settingsRow] = await db.select().from(shopSettings).limit(1);
      if (paymentMethod === 'COD' && !settingsRow?.codEnabled) {
        res.status(400).json({ error: 'Cash on Delivery is currently disabled. Please pay online via Razorpay or UPI.' });
        return;
      }
      if (paymentMethod === 'RAZORPAY' && !settingsRow?.razorpayEnabled) {
        res.status(400).json({ error: 'Razorpay online checkout is currently disabled. Please select UPI Direct.' });
        return;
      }
      if (paymentMethod === 'UPI' && !String(settingsRow?.upiId ?? '').trim()) {
        res.status(400).json({ error: 'UPI Direct is temporarily unavailable because the store UPI ID has not been configured yet. Please use Razorpay Online.' });
        return;
      }

      const createdOrder = await db.transaction(async (tx) => {
        let subtotal = 0;
        const verifiedItems: Array<{
          productId: number;
          variantId: number;
          productName: string;
          sizeLabel: string;
          unitPrice: number;
          quantity: number;
          lineTotal: number;
        }> = [];

        for (const [variantId, quantity] of requestedByVariant.entries()) {
          const [variant] = await tx
            .select()
            .from(productVariants)
            .where(eq(productVariants.id, variantId));
          if (!variant) {
            throw new Error('One of the selected sizes is no longer available.');
          }
          const [prod] = await tx.select().from(products).where(eq(products.id, variant.productId));
          if (!prod || !prod.isActive) {
            throw new Error('A product in your bag is currently unavailable.');
          }

          // Atomic conditional decrement prevents concurrent overselling
          const [decremented] = await tx
            .update(productVariants)
            .set({ stockQuantity: sql`${productVariants.stockQuantity} - ${quantity}` })
            .where(and(eq(productVariants.id, variantId), gte(productVariants.stockQuantity, quantity)))
            .returning({ id: productVariants.id });

          if (!decremented) {
            throw new Error(`Insufficient stock for ${prod.name} (${variant.sizeLabel}). Only ${variant.stockQuantity} left.`);
          }

          const lineTotal = variant.price * quantity;
          subtotal += lineTotal;
          verifiedItems.push({
            productId: prod.id,
            variantId: variant.id,
            productName: prod.name,
            sizeLabel: variant.sizeLabel,
            unitPrice: variant.price,
            quantity,
            lineTotal,
          });

          await tx.insert(inventoryLogs).values({
            productId: prod.id,
            variantId: variant.id,
            changeAmount: -quantity,
            reason: 'Customer order placed',
          });
        }

        let discountAmount = 0;
        let appliedCouponCode = '';
        if (couponCodeInput) {
          const [coupon] = await tx.select().from(coupons).where(eq(coupons.code, couponCodeInput));
          if (coupon) {
            const evalRes = evaluateCouponDiscount(coupon, subtotal);
            let allowed = evalRes.valid;
            if (allowed && coupon.onePerPhone) {
              const last10 = customerPhone.replace(/\D/g, '').slice(-10);
              const prior = await tx
                .select({ customerPhone: orders.customerPhone, orderStatus: orders.orderStatus })
                .from(orders)
                .where(eq(orders.couponCode, coupon.code));
              if (
                prior.some(
                  (o) =>
                    o.orderStatus !== 'Cancelled' &&
                    o.customerPhone.replace(/\D/g, '').slice(-10) === last10,
                )
              ) {
                allowed = false;
              }
            }
            if (allowed && evalRes.valid) {
              const [bumped] = await tx
                .update(coupons)
                .set({ usedCount: sql`${coupons.usedCount} + 1` })
                .where(
                  coupon.usageLimit && coupon.usageLimit > 0
                    ? and(eq(coupons.id, coupon.id), lt(coupons.usedCount, coupon.usageLimit))
                    : eq(coupons.id, coupon.id),
                )
                .returning({ id: coupons.id });
              if (bumped) {
                discountAmount = evalRes.discountAmount;
                appliedCouponCode = coupon.code;
              }
            }
          }
        }

        const totals = calculateOrderTotals({
          subtotal,
          discountAmount,
          freeDeliveryThreshold: settingsRow?.freeDeliveryThreshold ?? 0,
          standardDeliveryCharge: settingsRow?.standardDeliveryCharge ?? 80,
        });
        const deliveryCharge = totals.deliveryCharge;
        const totalAmount = totals.totalAmount;

        // Mark any open abandoned cart for this mobile number as recovered
        const normalizedPhone = customerPhone.replace(/\D/g, '');
        if (normalizedPhone.length >= 10) {
          await tx
            .update(abandonedCarts)
            .set({ status: 'recovered', updatedAt: new Date() })
            .where(and(eq(abandonedCarts.customerPhone, normalizedPhone), eq(abandonedCarts.status, 'open')));
        }

        const existingCust = await tx.select().from(customers).where(eq(customers.phone, customerPhone));
        let customerId: number;
        if (existingCust.length > 0) {
          customerId = existingCust[0].id;
          await tx
            .update(customers)
            .set({
              name: customerName,
              address: deliveryAddress,
              city,
              state,
              pincode,
              totalOrders: existingCust[0].totalOrders + 1,
              totalSpent: existingCust[0].totalSpent + totalAmount,
            })
            .where(eq(customers.id, customerId));
        } else {
          const [newCust] = await tx
            .insert(customers)
            .values({
              name: customerName,
              phone: customerPhone,
              address: deliveryAddress,
              city,
              state,
              pincode,
              totalOrders: 1,
              totalSpent: totalAmount,
            })
            .returning();
          customerId = newCust.id;
        }

        const orderCode = generateOrderCode();
        const [newOrder] = await tx
          .insert(orders)
          .values({
            orderCode,
            customerId,
            customerName,
            customerPhone,
            deliveryAddress,
            city,
            state,
            pincode,
            orderNotes,
            subtotal,
            deliveryCharge,
            discountAmount,
            couponCode: appliedCouponCode,
            totalAmount,
            paymentMethod,
            paymentStatus: 'pending',
            orderStatus: 'Pending',
            upiReference,
          })
          .returning();

        const insertedItems = await tx
          .insert(orderItems)
          .values(
            verifiedItems.map((vi) => ({
              orderId: newOrder.id,
              ...vi,
            })),
          )
          .returning();

        await tx.insert(payments).values({
          orderId: newOrder.id,
          provider: paymentMethod.toLowerCase(),
          providerOrderId: orderCode,
          providerPaymentId: upiReference,
          signatureVerified: false,
          amount: totalAmount,
          status: 'created',
        });

        return {
          ...newOrder,
          createdAt: newOrder.createdAt.toISOString(),
          items: insertedItems,
        };
      });

      invalidateStorefrontCache();
      const paymentToken = signPaymentToken(createdOrder.orderCode, createdOrder.totalAmount);
      res.status(201).json({ order: createdOrder, paymentToken });
    } catch (error) {
      console.error('Order placement failed:', error);
      const msg = error instanceof Error ? error.message : 'Unable to place order.';
      res.status(400).json({ error: msg });
    }
  });

  // Razorpay Create Order (Server-side only, authorized via signed paymentToken)
  app.post('/api/payments/razorpay/create-order', rateLimit('rzp-create', 15), async (req, res) => {
    try {
      const orderCode = String(req.body?.orderCode ?? '').trim();
      const paymentToken = String(req.body?.paymentToken ?? '').trim();
      if (!orderCode || !paymentToken) {
        res.status(400).json({ error: 'Missing order authorization details.' });
        return;
      }

      const [ord] = await db.select().from(orders).where(eq(orders.orderCode, orderCode));
      if (!ord) {
        res.status(404).json({ error: 'Order not found.' });
        return;
      }
      if (!verifyPaymentToken(paymentToken, ord.orderCode, ord.totalAmount)) {
        res.status(403).json({ error: 'Invalid or expired checkout session. Please place a fresh order.' });
        return;
      }
      if (ord.paymentMethod !== 'RAZORPAY') {
        res.status(400).json({ error: 'This order is not configured for Razorpay payment.' });
        return;
      }
      if (ord.paymentStatus === 'paid') {
        res.status(409).json({ error: 'Payment for this order has already been completed.' });
        return;
      }
      if (ord.orderStatus === 'Cancelled') {
        res.status(400).json({ error: 'Cannot initiate payment for a cancelled order.' });
        return;
      }

      const amountPaise = Math.round(ord.totalAmount * 100);
      if (amountPaise < 100) {
        res.status(400).json({ error: 'Minimum online payment amount is ₹1 (100 paise).' });
        return;
      }

      const keyId = process.env.RAZORPAY_KEY_ID;
      const keySecret = process.env.RAZORPAY_KEY_SECRET;
      if (!keyId || !keySecret) {
        res.status(401).json({
          error: 'Razorpay credentials are not configured on the server. Add RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET in Settings > Secrets, or choose UPI Direct.',
        });
        return;
      }

      const razorpay = new Razorpay({ key_id: keyId, key_secret: keySecret });

      // Reuse an existing unpaid Razorpay order bound to this checkout to avoid duplicate orders
      const [existingPayment] = await db
        .select()
        .from(payments)
        .where(eq(payments.orderId, ord.id));

      if (
        existingPayment?.providerOrderId &&
        existingPayment.providerOrderId.startsWith('order_') &&
        existingPayment.status === 'created' &&
        existingPayment.amount === ord.totalAmount
      ) {
        res.json({
          order_id: existingPayment.providerOrderId,
          razorpayOrderId: existingPayment.providerOrderId,
          amount: amountPaise,
          currency: 'INR',
          keyId,
        });
        return;
      }

      const rzpOrder = await razorpay.orders.create({
        amount: amountPaise,
        currency: 'INR',
        receipt: ord.orderCode,
        payment_capture: true,
        notes: {
          orderCode: ord.orderCode,
        },
      });

      await db
        .update(payments)
        .set({ providerOrderId: rzpOrder.id, status: 'created' })
        .where(eq(payments.orderId, ord.id));

      res.json({
        order_id: rzpOrder.id,
        razorpayOrderId: rzpOrder.id,
        amount: Number(rzpOrder.amount),
        currency: rzpOrder.currency,
        keyId,
      });
    } catch (error: unknown) {
      console.error('Razorpay create-order error:', error);
      const statusCode =
        typeof error === 'object' && error !== null && 'statusCode' in error
          ? Number((error as { statusCode?: number }).statusCode)
          : 500;
      if (statusCode === 401) {
        res.status(401).json({
          error: 'Razorpay authentication failed. Verify RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET in Settings > Secrets.',
        });
        return;
      }
      res.status(500).json({ error: 'Failed to initialize Razorpay payment order.' });
    }
  });

  // Razorpay Verify Signature + Order Binding + Server Payment Fetch
  app.post('/api/payments/razorpay/verify', rateLimit('rzp-verify', 15), async (req, res) => {
    try {
      const orderCode = String(req.body?.orderCode ?? '').trim();
      const paymentToken = String(req.body?.paymentToken ?? '').trim();
      const razorpayOrderId = String(req.body?.razorpay_order_id ?? '').trim();
      const razorpayPaymentId = String(req.body?.razorpay_payment_id ?? '').trim();
      const razorpaySignature = String(req.body?.razorpay_signature ?? '').trim();

      const keyId = process.env.RAZORPAY_KEY_ID;
      const keySecret = process.env.RAZORPAY_KEY_SECRET;
      if (!keyId || !keySecret) {
        res.status(401).json({ error: 'Razorpay credentials are not configured on the server.' });
        return;
      }
      if (!orderCode || !paymentToken || !razorpayOrderId || !razorpayPaymentId || !razorpaySignature) {
        res.status(400).json({ error: 'Missing required payment verification fields.' });
        return;
      }

      const [ord] = await db.select().from(orders).where(eq(orders.orderCode, orderCode));
      if (!ord) {
        res.status(404).json({ error: 'Order not found.' });
        return;
      }
      if (!verifyPaymentToken(paymentToken, ord.orderCode, ord.totalAmount)) {
        res.status(403).json({ error: 'Invalid or expired checkout session.' });
        return;
      }

      const [paymentRecord] = await db
        .select()
        .from(payments)
        .where(eq(payments.orderId, ord.id));

      if (!paymentRecord || !paymentRecord.providerOrderId.startsWith('order_')) {
        res.status(400).json({ error: 'No active Razorpay order found for verification.' });
        return;
      }

      // Bind Razorpay order ID strictly to the order ID issued by our server for this order
      const expectedOrdBuf = Buffer.from(paymentRecord.providerOrderId, 'utf8');
      const providedOrdBuf = Buffer.from(razorpayOrderId, 'utf8');
      if (
        expectedOrdBuf.length !== providedOrdBuf.length ||
        !crypto.timingSafeEqual(expectedOrdBuf, providedOrdBuf)
      ) {
        res.status(400).json({ error: 'Razorpay order ID mismatch for this order.' });
        return;
      }

      // Idempotency guard: never overwrite an already verified & paid order
      if (ord.paymentStatus === 'paid' && paymentRecord.signatureVerified) {
        if (paymentRecord.providerPaymentId === razorpayPaymentId) {
          res.json({ verified: true, orderCode: ord.orderCode });
          return;
        }
        res.status(409).json({ error: 'This order has already been paid.' });
        return;
      }

      const expectedSig = crypto
        .createHmac('sha256', keySecret)
        .update(`${razorpayOrderId}|${razorpayPaymentId}`)
        .digest('hex');

      const sigBuf = Buffer.from(razorpaySignature, 'utf8');
      const expBuf = Buffer.from(expectedSig, 'utf8');
      if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
        await db.transaction(async (tx) => {
          await tx.update(orders).set({ paymentStatus: 'failed', updatedAt: new Date() }).where(eq(orders.id, ord.id));
          await tx.update(payments).set({ status: 'failed' }).where(eq(payments.orderId, ord.id));
        });
        res.status(400).json({ error: 'Payment signature verification failed.' });
        return;
      }

      // Verify payment state, amount, currency, and order_id directly with Razorpay API
      const expectedPaise = Math.round(ord.totalAmount * 100);
      const razorpay = new Razorpay({ key_id: keyId, key_secret: keySecret });
      const rzpPayment = await razorpay.payments.fetch(razorpayPaymentId);

      if (
        !rzpPayment ||
        rzpPayment.order_id !== razorpayOrderId ||
        Number(rzpPayment.amount) !== expectedPaise ||
        rzpPayment.currency !== 'INR'
      ) {
        await db.transaction(async (tx) => {
          await tx.update(orders).set({ paymentStatus: 'failed', updatedAt: new Date() }).where(eq(orders.id, ord.id));
          await tx.update(payments).set({ providerPaymentId: razorpayPaymentId, status: 'failed' }).where(eq(payments.orderId, ord.id));
        });
        res.status(400).json({ error: 'Payment amount or order details could not be verified with Razorpay.' });
        return;
      }

      if (rzpPayment.status === 'authorized') {
        await razorpay.payments.capture(razorpayPaymentId, expectedPaise, 'INR');
      } else if (rzpPayment.status !== 'captured') {
        await db.transaction(async (tx) => {
          await tx.update(orders).set({ paymentStatus: 'failed', updatedAt: new Date() }).where(eq(orders.id, ord.id));
          await tx.update(payments).set({ providerPaymentId: razorpayPaymentId, status: 'failed' }).where(eq(payments.orderId, ord.id));
        });
        res.status(400).json({ error: 'Payment was not captured by Razorpay.' });
        return;
      }

      await db.transaction(async (tx) => {
        await tx
          .update(orders)
          .set({ paymentStatus: 'paid', orderStatus: 'Confirmed', updatedAt: new Date() })
          .where(eq(orders.id, ord.id));

        await tx
          .update(payments)
          .set({
            providerPaymentId: razorpayPaymentId,
            signatureVerified: true,
            status: 'verified',
          })
          .where(eq(payments.orderId, ord.id));
      });

      res.json({ verified: true, orderCode: ord.orderCode });
    } catch (error) {
      console.error('Razorpay verify error:', error);
      res.status(500).json({ error: 'Unable to verify payment signature.' });
    }
  });

  // Lookup Order Status by Order Code & Phone (Rate-limited & PII-minimized)
  app.get('/api/orders/track', rateLimit('orders-track', 20), async (req, res) => {
    try {
      const code = String(req.query.code ?? '').trim().toUpperCase();
      const phone = String(req.query.phone ?? '').replace(/\D/g, '');
      if (!code || phone.length < 6) {
        res.status(400).json({ error: 'Provide both Order ID and at least 6 digits of your mobile number.' });
        return;
      }

      const [ord] = await db.select().from(orders).where(eq(orders.orderCode, code));
      const storedDigits = ord?.customerPhone.replace(/\D/g, '') ?? '';
      const phoneMatches =
        Boolean(ord) &&
        (phone.length >= 10
          ? storedDigits.slice(-10) === phone.slice(-10)
          : storedDigits.slice(-6) === phone.slice(-6));

      if (!ord || !phoneMatches) {
        res.status(404).json({ error: 'No matching order found for those details.' });
        return;
      }

      const items = await db.select().from(orderItems).where(eq(orderItems.orderId, ord.id));
      const maskedPhone =
        storedDigits.length >= 4 ? `••••••${storedDigits.slice(-4)}` : '••••';

      res.json({
        order: {
          ...ord,
          customerPhone: maskedPhone,
          deliveryAddress: `${ord.city}, ${ord.state} - ${ord.pincode}`,
          createdAt: ord.createdAt.toISOString(),
          items,
        },
      });
    } catch (error) {
      console.error('Order track error:', error);
      res.status(500).json({ error: 'Unable to check order status right now.' });
    }
  });

  // Customer Submit Product Review (queued for shopkeeper moderation)
  app.post('/api/reviews', rateLimit('reviews-create', 10), async (req, res) => {
    try {
      const productId = Number(req.body?.productId);
      const authorName = String(req.body?.authorName ?? '').trim().slice(0, 80);
      const rating = Math.max(1, Math.min(5, Math.round(Number(req.body?.rating) || 5)));
      const comment = String(req.body?.comment ?? '').trim().slice(0, 600);

      if (!productId || !authorName || !comment) {
        res.status(400).json({ error: 'Please fill in your name, rating, and review.' });
        return;
      }

      const [prod] = await db.select({ id: products.id }).from(products).where(eq(products.id, productId));
      if (!prod) {
        res.status(404).json({ error: 'Product not found.' });
        return;
      }

      const [created] = await db
        .insert(reviews)
        .values({ productId, authorName, rating, comment, isApproved: false })
        .returning();

      res.status(201).json({
        pendingApproval: true,
        message: 'Thank you — your review has been submitted and will appear after approval.',
        review: { ...created, createdAt: created.createdAt.toISOString() },
      });
    } catch (error) {
      console.error('Review error:', error);
      res.status(500).json({ error: 'Unable to save review.' });
    }
  });

  // Customer Post Question in Community (queued for shopkeeper moderation)
  app.post('/api/community', rateLimit('community-create', 10), async (req, res) => {
    try {
      const title = String(req.body?.title ?? '').trim().slice(0, 140);
      const body = String(req.body?.body ?? '').trim().slice(0, 800);
      const authorName = String(req.body?.authorName ?? '').trim().slice(0, 80) || 'Guest Enthusiast';

      if (!title || !body) {
        res.status(400).json({ error: 'Please provide a question title and details.' });
        return;
      }

      const [created] = await db
        .insert(communityPosts)
        .values({
          title,
          body,
          postType: 'question',
          authorName,
          isAdminPost: false,
          isApproved: false,
          replyText: '',
        })
        .returning();

      res.status(201).json({
        pendingApproval: true,
        message: 'Your question has been submitted and will appear once approved by our team.',
        post: { ...created, createdAt: created.createdAt.toISOString() },
      });
    } catch (error) {
      console.error('Community post error:', error);
      res.status(500).json({ error: 'Unable to publish question.' });
    }
  });

  // Newsletter Signup (increments count only for newly inserted unique emails)
  app.post('/api/newsletter', rateLimit('newsletter-signup', 15), async (req, res) => {
    try {
      const email = String(req.body?.email ?? '').trim().toLowerCase().slice(0, 160);
      if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        res.status(400).json({ error: 'Please enter a valid email address.' });
        return;
      }

      const inserted = await db
        .insert(newsletterSubscribers)
        .values({ email })
        .onConflictDoNothing({ target: newsletterSubscribers.email })
        .returning({ id: newsletterSubscribers.id });

      if (inserted.length > 0) {
        await db
          .update(shopSettings)
          .set({ newsletterSubscribersCount: sql`${shopSettings.newsletterSubscribersCount} + 1` });
      }

      res.json({ subscribed: true, alreadySubscribed: inserted.length === 0 });
    } catch (error) {
      console.error('Newsletter error:', error);
      res.status(500).json({ error: 'Unable to subscribe right now.' });
    }
  });

  // ==================== ADMIN & SHOPKEEPER APIs ====================

  app.get('/api/admin/dashboard', requireAuth, requireAdmin, async (req, res) => {
    try {
      await ensureSeeded();
      const adminUser = (req as AuthRequest & { adminUser?: typeof adminUsers.$inferSelect }).adminUser;
      const [
        settingsRows,
        allCats,
        allProducts,
        allOrders,
        allOrderItems,
        allCoupons,
        allReviews,
        allPosts,
        allCustomers,
        allAdmins,
        allPayments,
        allAbandonedCarts,
      ] = await Promise.all([
        db.select().from(shopSettings).limit(1),
        db.select().from(categories).orderBy(asc(categories.displayOrder), asc(categories.id)),
        getHydratedProducts(true),
        db.select().from(orders).orderBy(desc(orders.createdAt)),
        db.select().from(orderItems),
        db.select().from(coupons).orderBy(desc(coupons.id)),
        db.select().from(reviews).orderBy(desc(reviews.createdAt)),
        db.select().from(communityPosts).orderBy(desc(communityPosts.createdAt)),
        db.select().from(customers).orderBy(desc(customers.totalSpent)),
        db.select().from(adminUsers).orderBy(asc(adminUsers.id)),
        db.select().from(payments).orderBy(desc(payments.createdAt)),
        db.select().from(abandonedCarts).orderBy(desc(abandonedCarts.updatedAt)).limit(100),
      ]);
      const settingsRow = settingsRows[0];

      const hydratedOrders = allOrders.map((o) => ({
        ...o,
        createdAt: o.createdAt.toISOString(),
        items: allOrderItems.filter((oi) => oi.orderId === o.id),
      }));

      res.json({
        currentAdmin: adminUser,
        settings: settingsRow,
        categories: allCats,
        products: allProducts,
        orders: hydratedOrders,
        coupons: allCoupons.map((c) => ({
          ...c,
          expiresAt: c.expiresAt ? c.expiresAt.toISOString() : null,
        })),
        reviews: allReviews.map((r) => ({ ...r, createdAt: r.createdAt.toISOString() })),
        communityPosts: allPosts.map((p) => ({ ...p, createdAt: p.createdAt.toISOString() })),
        customers: allCustomers.map((c) => ({ ...c, createdAt: c.createdAt.toISOString() })),
        adminUsers: allAdmins.map((a) => ({ ...a, createdAt: a.createdAt.toISOString() })),
        payments: allPayments.map((p) => ({ ...p, createdAt: p.createdAt.toISOString() })),
        abandonedCarts: allAbandonedCarts.map((c) => ({
          ...c,
          createdAt: c.createdAt.toISOString(),
          updatedAt: c.updatedAt.toISOString(),
        })),
      });
    } catch (error) {
      console.error('Admin dashboard error:', error);
      res.status(500).json({ error: 'Unable to load shopkeeper dashboard.' });
    }
  });

  // Update abandoned cart status (dismiss / recover)
  app.patch('/api/admin/abandoned-carts/:id', requireAuth, requireAdmin, async (req, res) => {
    try {
      const id = Number(req.params.id);
      const status = req.body?.status === 'recovered' ? 'recovered' : 'dismissed';
      await db
        .update(abandonedCarts)
        .set({ status, updatedAt: new Date() })
        .where(eq(abandonedCarts.id, id));
      res.json({ updated: true });
    } catch (error) {
      console.error('Update abandoned cart error:', error);
      res.status(500).json({ error: 'Unable to update cart record.' });
    }
  });

  // AI Voice Transcription (Gujarati / Hindi / English)
  app.post('/api/ai/transcribe-voice', requireAuth, requireAdmin, async (req, res) => {
    try {
      const audioBase64 = String(req.body?.audioBase64 ?? '');
      const mimeType = String(req.body?.mimeType ?? 'audio/webm');
      if (!audioBase64) {
        res.status(400).json({ error: 'No audio recording received.' });
        return;
      }
      const transcript = await transcribeShopkeeperVoice({ audioBase64, mimeType });
      res.json({ transcript });
    } catch (error) {
      console.error('Voice transcription failed:', error);
      const message = error instanceof Error ? error.message : 'Voice transcription failed.';
      res.status(500).json({ error: message });
    }
  });

  // AI Product Suggestions from Photo + Voice/Notes
  app.post('/api/ai/suggest-product', requireAuth, requireAdmin, async (req, res) => {
    try {
      const imageBase64 = req.body?.imageBase64 ? String(req.body.imageBase64) : undefined;
      const mimeType = req.body?.mimeType ? String(req.body.mimeType) : undefined;
      const voiceOrTextNotes = String(req.body?.notes ?? '');
      const cats = await db.select().from(categories).orderBy(asc(categories.displayOrder));
      const suggestion = await suggestAttarFromPhotoAndNotes({
        imageBase64,
        mimeType,
        voiceOrTextNotes,
        categoriesList: cats.map((c) => c.name),
      });
      res.json({ suggestion });
    } catch (error) {
      console.error('AI product suggestion failed:', error);
      const message = error instanceof Error ? error.message : 'AI suggestion failed.';
      res.status(500).json({ error: message });
    }
  });

  // AI Community Reply Draft
  app.post('/api/ai/draft-community-reply', requireAuth, requireAdmin, async (req, res) => {
    try {
      const title = String(req.body?.title ?? '').trim().slice(0, 160);
      const body = String(req.body?.body ?? '').trim().slice(0, 800);
      if (!title && !body) {
        res.status(400).json({ error: 'Question details are required.' });
        return;
      }
      const [settingsRow] = await db.select().from(shopSettings).limit(1);
      const draft = await draftCommunityReply({
        title,
        body,
        shopName: settingsRow?.shopName,
      });
      res.json({ draft });
    } catch (error) {
      console.error('AI reply draft failed:', error);
      const message = error instanceof Error ? error.message : 'Unable to draft reply.';
      res.status(500).json({ error: message });
    }
  });

  // AI Multilingual Description Generator (English / Hindi / Gujarati)
  app.post('/api/ai/translate-description', requireAuth, requireAdmin, async (req, res) => {
    try {
      const name = String(req.body?.name ?? '').trim().slice(0, 120);
      const description = String(req.body?.description ?? '').trim().slice(0, 800);
      const notes = String(req.body?.notes ?? '').trim().slice(0, 300);
      if (!name || !description) {
        res.status(400).json({ error: 'Product name and description are required.' });
        return;
      }
      const copy = await translateProductCopy({ name, description, notes });
      res.json({ copy });
    } catch (error) {
      console.error('AI multilingual copy failed:', error);
      const message = error instanceof Error ? error.message : 'Unable to generate translations.';
      res.status(500).json({ error: message });
    }
  });

  // Create Product
  app.post('/api/admin/products', requireAuth, requireAdmin, async (req, res) => {
    try {
      const body = req.body ?? {};
      const name = String(body.name ?? '').trim();
      const description = String(body.description ?? '').trim();
      if (!name || !description) {
        res.status(400).json({ error: 'Product name and description are required.' });
        return;
      }

      const baseSlug = slugify(name);
      const uniqueSlug = `${baseSlug}-${Math.floor(100 + Math.random() * 899)}`;
      const categoryId = body.categoryId ? Number(body.categoryId) : null;
      const imagesInput = Array.isArray(body.images) ? body.images : [];
      const variantsInput = Array.isArray(body.variants) ? body.variants : [];

      if (variantsInput.length === 0) {
        res.status(400).json({ error: 'Add at least one size and price.' });
        return;
      }

      const created = await db.transaction(async (tx) => {
        const [prod] = await tx
          .insert(products)
          .values({
            name,
            slug: uniqueSlug,
            description,
            categoryId,
            fragranceFamily: String(body.fragranceFamily ?? 'Oud'),
            intensity: String(body.intensity ?? 'Balanced'),
            topNotes: String(body.topNotes ?? ''),
            middleNotes: String(body.middleNotes ?? ''),
            baseNotes: String(body.baseNotes ?? ''),
            discountPercent: Math.max(0, Math.min(80, Number(body.discountPercent) || 0)),
            isFeatured: Boolean(body.isFeatured),
            isBestSeller: Boolean(body.isBestSeller),
            isNewArrival: Boolean(body.isNewArrival ?? true),
            isGiftSet: Boolean(body.isGiftSet),
            isActive: body.isActive !== false,
          })
          .returning();

        const cleanImages = imagesInput
          .filter((img: unknown) => typeof img === 'string' && img.length > 0)
          .slice(0, 6);

        if (cleanImages.length === 0) {
          cleanImages.push('/src/assets/images/attar_royal_oud_1796980164801.jpg');
        }

        await tx.insert(productImages).values(
          cleanImages.map((url: string, idx: number) => ({
            productId: prod.id,
            url,
            altText: name,
            sortOrder: idx,
          })),
        );

        await tx.insert(productVariants).values(
          variantsInput.map((v: { sizeLabel?: string; price?: number; compareAtPrice?: number | null; stockQuantity?: number }) => ({
            productId: prod.id,
            sizeLabel: String(v.sizeLabel || '6ml'),
            price: Math.max(1, Math.round(Number(v.price) || 499)),
            compareAtPrice: v.compareAtPrice ? Math.round(Number(v.compareAtPrice)) : null,
            stockQuantity: Math.max(0, Math.round(Number(v.stockQuantity) ?? 20)),
            sku: `AHP-${prod.id}-${String(v.sizeLabel || '6ML').toUpperCase().replace(/[^A-Z0-9]/g, '')}`,
          })),
        );

        return prod;
      });

      res.status(201).json({ product: created });
    } catch (error) {
      console.error('Create product failed:', error);
      res.status(500).json({ error: 'Unable to publish product.' });
    }
  });

  // Update Product
  app.put('/api/admin/products/:id', requireAuth, requireAdmin, async (req, res) => {
    try {
      const id = Number(req.params.id);
      const body = req.body ?? {};
      const name = String(body.name ?? '').trim();
      const description = String(body.description ?? '').trim();
      if (!id || !name || !description) {
        res.status(400).json({ error: 'Valid product ID, name, and description required.' });
        return;
      }

      await db.transaction(async (tx) => {
        await tx
          .update(products)
          .set({
            name,
            description,
            categoryId: body.categoryId ? Number(body.categoryId) : null,
            fragranceFamily: String(body.fragranceFamily ?? 'Oud'),
            intensity: String(body.intensity ?? 'Balanced'),
            topNotes: String(body.topNotes ?? ''),
            middleNotes: String(body.middleNotes ?? ''),
            baseNotes: String(body.baseNotes ?? ''),
            discountPercent: Math.max(0, Math.min(80, Number(body.discountPercent) || 0)),
            isFeatured: Boolean(body.isFeatured),
            isBestSeller: Boolean(body.isBestSeller),
            isNewArrival: Boolean(body.isNewArrival),
            isGiftSet: Boolean(body.isGiftSet),
            isActive: body.isActive !== false,
            updatedAt: new Date(),
          })
          .where(eq(products.id, id));

        if (Array.isArray(body.images) && body.images.length > 0) {
          await tx.delete(productImages).where(eq(productImages.productId, id));
          await tx.insert(productImages).values(
            body.images.slice(0, 6).map((url: string, idx: number) => ({
              productId: id,
              url,
              altText: name,
              sortOrder: idx,
            })),
          );
        }

        if (Array.isArray(body.variants) && body.variants.length > 0) {
          await tx.delete(productVariants).where(eq(productVariants.productId, id));
          await tx.insert(productVariants).values(
            body.variants.map((v: { sizeLabel?: string; price?: number; compareAtPrice?: number | null; stockQuantity?: number }) => ({
              productId: id,
              sizeLabel: String(v.sizeLabel || '6ml'),
              price: Math.max(1, Math.round(Number(v.price) || 499)),
              compareAtPrice: v.compareAtPrice ? Math.round(Number(v.compareAtPrice)) : null,
              stockQuantity: Math.max(0, Math.round(Number(v.stockQuantity) ?? 20)),
              sku: `AHP-${id}-${String(v.sizeLabel || '6ML').toUpperCase().replace(/[^A-Z0-9]/g, '')}`,
            })),
          );
        }
      });

      res.json({ updated: true });
    } catch (error) {
      console.error('Update product failed:', error);
      res.status(500).json({ error: 'Unable to update product.' });
    }
  });

  // Duplicate Product
  app.post('/api/admin/products/:id/duplicate', requireAuth, requireAdmin, async (req, res) => {
    try {
      const id = Number(req.params.id);
      const [orig] = await db.select().from(products).where(eq(products.id, id));
      if (!orig) {
        res.status(404).json({ error: 'Product not found.' });
        return;
      }
      const imgs = await db.select().from(productImages).where(eq(productImages.productId, id));
      const vars = await db.select().from(productVariants).where(eq(productVariants.productId, id));

      const [copy] = await db
        .insert(products)
        .values({
          name: `${orig.name} (Reserve)`,
          slug: `${slugify(orig.name)}-${Math.floor(100 + Math.random() * 899)}`,
          description: orig.description,
          categoryId: orig.categoryId,
          fragranceFamily: orig.fragranceFamily,
          intensity: orig.intensity,
          topNotes: orig.topNotes,
          middleNotes: orig.middleNotes,
          baseNotes: orig.baseNotes,
          discountPercent: orig.discountPercent,
          isFeatured: false,
          isBestSeller: false,
          isNewArrival: true,
          isGiftSet: orig.isGiftSet,
          isActive: true,
        })
        .returning();

      if (imgs.length > 0) {
        await db.insert(productImages).values(
          imgs.map((im) => ({
            productId: copy.id,
            url: im.url,
            altText: copy.name,
            sortOrder: im.sortOrder,
          })),
        );
      }

      if (vars.length > 0) {
        await db.insert(productVariants).values(
          vars.map((v) => ({
            productId: copy.id,
            sizeLabel: v.sizeLabel,
            price: v.price,
            compareAtPrice: v.compareAtPrice,
            stockQuantity: v.stockQuantity,
            sku: `AHP-${copy.id}-${v.sizeLabel.toUpperCase()}`,
          })),
        );
      }

      res.status(201).json({ product: copy });
    } catch (error) {
      console.error('Duplicate failed:', error);
      res.status(500).json({ error: 'Unable to duplicate product.' });
    }
  });

  // Delete Product
  app.delete('/api/admin/products/:id', requireAuth, requireAdmin, async (req, res) => {
    try {
      const id = Number(req.params.id);
      await db.delete(products).where(eq(products.id, id));
      res.json({ deleted: true });
    } catch (error) {
      console.error('Delete product failed:', error);
      res.status(500).json({ error: 'Unable to delete product.' });
    }
  });

  // Bulk CSV Import
  app.post('/api/admin/products/bulk-import', requireAuth, requireAdmin, async (req, res) => {
    try {
      const rows = Array.isArray(req.body?.rows) ? req.body.rows : [];
      if (rows.length === 0) {
        res.status(400).json({ error: 'No product rows found in CSV.' });
        return;
      }

      const cats = await db.select().from(categories);
      const catByName = new Map(cats.map((c) => [c.name.toLowerCase(), c.id]));

      let importedCount = 0;
      for (const row of rows.slice(0, 100)) {
        const name = String(row.name ?? '').trim();
        if (!name) continue;
        const catId = catByName.get(String(row.category ?? '').trim().toLowerCase()) ?? cats[0]?.id ?? null;
        const [prod] = await db
          .insert(products)
          .values({
            name,
            slug: `${slugify(name)}-${Math.floor(100 + Math.random() * 899)}`,
            description: String(row.description || 'Pure artisanal Arabic attar perfume oil.'),
            categoryId: catId,
            fragranceFamily: String(row.fragranceFamily || 'Oud'),
            intensity: String(row.intensity || 'Balanced'),
            topNotes: String(row.topNotes || 'Saffron'),
            middleNotes: String(row.middleNotes || 'Damask Rose'),
            baseNotes: String(row.baseNotes || 'Aged Oud, Sandalwood'),
            isNewArrival: true,
            isActive: true,
          })
          .returning();

        await db.insert(productImages).values({
          productId: prod.id,
          url: '/src/assets/images/attar_royal_oud_1796980164801.jpg',
          altText: name,
          sortOrder: 0,
        });

        const basePrice6ml = Math.max(100, Number(row.price6ml) || 950);
        await db.insert(productVariants).values([
          { productId: prod.id, sizeLabel: '3ml', price: Math.round(basePrice6ml * 0.56), stockQuantity: Number(row.stock) || 20, sku: `CSV-${prod.id}-3` },
          { productId: prod.id, sizeLabel: '6ml', price: basePrice6ml, stockQuantity: Number(row.stock) || 20, sku: `CSV-${prod.id}-6` },
          { productId: prod.id, sizeLabel: '12ml', price: Math.round(basePrice6ml * 1.85), stockQuantity: Number(row.stock) || 15, sku: `CSV-${prod.id}-12` },
        ]);
        importedCount += 1;
      }

      res.json({ importedCount });
    } catch (error) {
      console.error('Bulk CSV import error:', error);
      res.status(500).json({ error: 'Unable to import CSV rows.' });
    }
  });

  // Categories CRUD
  app.post('/api/admin/categories', requireAuth, requireAdmin, async (req, res) => {
    try {
      const name = String(req.body?.name ?? '').trim();
      const description = String(req.body?.description ?? '').trim();
      if (!name) {
        res.status(400).json({ error: 'Category name is required.' });
        return;
      }
      const [created] = await db
        .insert(categories)
        .values({
          name,
          slug: `${slugify(name)}-${Math.floor(10 + Math.random() * 89)}`,
          description,
          isFeatured: Boolean(req.body?.isFeatured),
        })
        .returning();
      res.status(201).json({ category: created });
    } catch (error) {
      console.error('Create category error:', error);
      res.status(500).json({ error: 'Unable to create category.' });
    }
  });

  app.put('/api/admin/categories/:id', requireAuth, requireAdmin, async (req, res) => {
    try {
      const id = Number(req.params.id);
      const name = String(req.body?.name ?? '').trim();
      const description = String(req.body?.description ?? '').trim();
      if (!id || !name) {
        res.status(400).json({ error: 'Category name is required.' });
        return;
      }
      await db
        .update(categories)
        .set({ name, description, isFeatured: Boolean(req.body?.isFeatured) })
        .where(eq(categories.id, id));
      res.json({ updated: true });
    } catch (error) {
      console.error('Update category error:', error);
      res.status(500).json({ error: 'Unable to update category.' });
    }
  });

  app.delete('/api/admin/categories/:id', requireAuth, requireAdmin, async (req, res) => {
    try {
      const id = Number(req.params.id);
      await db.delete(categories).where(eq(categories.id, id));
      res.json({ deleted: true });
    } catch (error) {
      console.error('Delete category error:', error);
      res.status(500).json({ error: 'Unable to delete category.' });
    }
  });

  // Order Status & Payment Status Management (restores/re-reserves stock atomically on cancel/reopen)
  app.patch('/api/admin/orders/:id/status', requireAuth, requireAdmin, async (req, res) => {
    try {
      const id = Number(req.params.id);
      const orderStatus = req.body?.orderStatus as (typeof ALLOWED_ORDER_STATUSES)[number] | undefined;
      const paymentStatus = req.body?.paymentStatus as string | undefined;

      if (orderStatus && !ALLOWED_ORDER_STATUSES.includes(orderStatus)) {
        res.status(400).json({ error: 'Invalid order status.' });
        return;
      }

      const result = await db.transaction(async (tx) => {
        const [existing] = await tx.select().from(orders).where(eq(orders.id, id));
        if (!existing) return { notFound: true as const };

        const updates: Record<string, unknown> = { updatedAt: new Date() };
        if (orderStatus) updates.orderStatus = orderStatus;
        if (paymentStatus && ['pending', 'paid', 'failed', 'refunded'].includes(paymentStatus)) {
          updates.paymentStatus = paymentStatus;
        }

        if (orderStatus === 'Cancelled' && existing.orderStatus !== 'Cancelled') {
          await restoreOrderStock(tx, id, 'Order cancelled — stock restored');
        } else if (
          orderStatus &&
          orderStatus !== 'Cancelled' &&
          existing.orderStatus === 'Cancelled'
        ) {
          const items = await tx.select().from(orderItems).where(eq(orderItems.orderId, id));
          for (const item of items) {
            if (!item.variantId) continue;
            const [dec] = await tx
              .update(productVariants)
              .set({ stockQuantity: sql`${productVariants.stockQuantity} - ${item.quantity}` })
              .where(
                and(
                  eq(productVariants.id, item.variantId),
                  gte(productVariants.stockQuantity, item.quantity),
                ),
              )
              .returning({ id: productVariants.id, productId: productVariants.productId });
            if (!dec) {
              throw new Error(`Insufficient stock to reopen order for ${item.productName} (${item.sizeLabel}).`);
            }
            await tx.insert(inventoryLogs).values({
              productId: dec.productId,
              variantId: dec.id,
              changeAmount: -item.quantity,
              reason: 'Cancelled order reopened',
            });
          }
        }

        await tx.update(orders).set(updates).where(eq(orders.id, id));
        if (paymentStatus === 'refunded') {
          await tx.update(payments).set({ status: 'refunded' }).where(eq(payments.orderId, id));
        } else if (paymentStatus === 'paid') {
          await tx
            .update(payments)
            .set({ status: 'verified', signatureVerified: true })
            .where(eq(payments.orderId, id));
        }
        return { notFound: false as const };
      });

      if (result.notFound) {
        res.status(404).json({ error: 'Order not found.' });
        return;
      }

      res.json({ updated: true });
    } catch (error) {
      console.error('Update order status error:', error);
      const msg = error instanceof Error ? error.message : 'Unable to update order.';
      const status = msg.startsWith('Insufficient stock') ? 409 : 500;
      res.status(status).json({ error: msg });
    }
  });

  // Inventory Quick Stock Update
  app.patch('/api/admin/inventory/:variantId', requireAuth, requireAdmin, async (req, res) => {
    try {
      const variantId = Number(req.params.variantId);
      const stockQuantity = Math.max(0, Math.round(Number(req.body?.stockQuantity) ?? 0));
      const [variant] = await db.select().from(productVariants).where(eq(productVariants.id, variantId));
      if (!variant) {
        res.status(404).json({ error: 'Variant not found.' });
        return;
      }
      const delta = stockQuantity - variant.stockQuantity;
      await db.update(productVariants).set({ stockQuantity }).where(eq(productVariants.id, variantId));
      await db.insert(inventoryLogs).values({
        productId: variant.productId,
        variantId,
        changeAmount: delta,
        reason: 'Shopkeeper stock adjustment',
      });
      res.json({ updated: true, stockQuantity });
    } catch (error) {
      console.error('Inventory update error:', error);
      res.status(500).json({ error: 'Unable to update stock.' });
    }
  });

  // Coupons CRUD
  app.post('/api/admin/coupons', requireAuth, requireAdmin, async (req, res) => {
    try {
      const code = String(req.body?.code ?? '').trim().toUpperCase();
      const discountType = req.body?.discountType === 'flat' ? 'flat' : 'percent';
      const discountValue = Math.max(1, Math.round(Number(req.body?.discountValue) || 10));
      const minOrderAmount = Math.max(0, Math.round(Number(req.body?.minOrderAmount) || 0));
      const maxDiscount = Math.max(50, Math.round(Number(req.body?.maxDiscount) || 2000));
      const description = String(req.body?.description ?? '').trim();
      const usageLimitRaw = Number(req.body?.usageLimit);
      const usageLimit = Number.isInteger(usageLimitRaw) && usageLimitRaw > 0 ? usageLimitRaw : null;
      const expiresAtRaw = String(req.body?.expiresAt ?? '').trim();
      const expiresAt = expiresAtRaw ? new Date(`${expiresAtRaw}T23:59:59Z`) : null;
      const onePerPhone = Boolean(req.body?.onePerPhone);

      if (!code) {
        res.status(400).json({ error: 'Coupon code is required.' });
        return;
      }

      const [created] = await db
        .insert(coupons)
        .values({
          code,
          description,
          discountType,
          discountValue,
          minOrderAmount,
          maxDiscount,
          usageLimit,
          expiresAt: expiresAt && Number.isFinite(expiresAt.getTime()) ? expiresAt : null,
          onePerPhone,
          isActive: true,
        })
        .returning();
      invalidateStorefrontCache();
      res.status(201).json({
        coupon: { ...created, expiresAt: created.expiresAt ? created.expiresAt.toISOString() : null },
      });
    } catch (error) {
      console.error('Create coupon error:', error);
      res.status(500).json({ error: 'Unable to create coupon. Code may already exist.' });
    }
  });

  app.patch('/api/admin/coupons/:id', requireAuth, requireAdmin, async (req, res) => {
    try {
      const id = Number(req.params.id);
      await db.update(coupons).set({ isActive: Boolean(req.body?.isActive) }).where(eq(coupons.id, id));
      res.json({ updated: true });
    } catch (error) {
      console.error('Toggle coupon error:', error);
      res.status(500).json({ error: 'Unable to update coupon.' });
    }
  });

  app.delete('/api/admin/coupons/:id', requireAuth, requireAdmin, async (req, res) => {
    try {
      const id = Number(req.params.id);
      await db.delete(coupons).where(eq(coupons.id, id));
      res.json({ deleted: true });
    } catch (error) {
      console.error('Delete coupon error:', error);
      res.status(500).json({ error: 'Unable to delete coupon.' });
    }
  });

  // Reviews Moderation
  app.patch('/api/admin/reviews/:id', requireAuth, requireAdmin, async (req, res) => {
    try {
      const id = Number(req.params.id);
      await db.update(reviews).set({ isApproved: Boolean(req.body?.isApproved) }).where(eq(reviews.id, id));
      res.json({ updated: true });
    } catch (error) {
      console.error('Moderate review error:', error);
      res.status(500).json({ error: 'Unable to update review.' });
    }
  });

  // Community Moderation & Announcements
  app.post('/api/admin/community', requireAuth, requireAdmin, async (req, res) => {
    try {
      const title = String(req.body?.title ?? '').trim();
      const body = String(req.body?.body ?? '').trim();
      const postType = ['announcement', 'offer', 'question', 'review'].includes(String(req.body?.postType))
        ? String(req.body?.postType)
        : 'announcement';

      if (!title || !body) {
        res.status(400).json({ error: 'Title and message are required.' });
        return;
      }

      const [created] = await db
        .insert(communityPosts)
        .values({
          title,
          body,
          postType,
          authorName: 'Al-Hafiz Perfume Atelier',
          isAdminPost: true,
          isApproved: true,
          replyText: '',
        })
        .returning();

      res.status(201).json({ post: { ...created, createdAt: created.createdAt.toISOString() } });
    } catch (error) {
      console.error('Admin community post error:', error);
      res.status(500).json({ error: 'Unable to publish announcement.' });
    }
  });

  app.patch('/api/admin/community/:id', requireAuth, requireAdmin, async (req, res) => {
    try {
      const id = Number(req.params.id);
      const updates: Record<string, unknown> = {};
      if (typeof req.body?.isApproved === 'boolean') updates.isApproved = req.body.isApproved;
      if (typeof req.body?.replyText === 'string') updates.replyText = req.body.replyText.trim();
      await db.update(communityPosts).set(updates).where(eq(communityPosts.id, id));
      res.json({ updated: true });
    } catch (error) {
      console.error('Admin community update error:', error);
      res.status(500).json({ error: 'Unable to update community post.' });
    }
  });

  app.delete('/api/admin/community/:id', requireAuth, requireAdmin, async (req, res) => {
    try {
      const id = Number(req.params.id);
      await db.delete(communityPosts).where(eq(communityPosts.id, id));
      res.json({ deleted: true });
    } catch (error) {
      console.error('Admin community delete error:', error);
      res.status(500).json({ error: 'Unable to delete community post.' });
    }
  });

  // Shop Settings Update
  app.put('/api/admin/settings', requireAuth, requireAdmin, async (req, res) => {
    try {
      const body = req.body ?? {};
      const [existing] = await db.select().from(shopSettings).limit(1);
      if (!existing) {
        res.status(404).json({ error: 'Settings not initialized.' });
        return;
      }

      const [updated] = await db
        .update(shopSettings)
        .set({
          shopName: String(body.shopName ?? existing.shopName),
          tagline: String(body.tagline ?? existing.tagline),
          whatsappNumber: String(body.whatsappNumber ?? existing.whatsappNumber).replace(/\D/g, ''),
          supportEmail: String(body.supportEmail ?? existing.supportEmail),
          address: String(body.address ?? existing.address),
          freeDeliveryThreshold: Math.max(0, Number(body.freeDeliveryThreshold ?? existing.freeDeliveryThreshold)),
          standardDeliveryCharge: Math.max(0, Number(body.standardDeliveryCharge ?? existing.standardDeliveryCharge)),
          heroHeadline: String(body.heroHeadline ?? existing.heroHeadline),
          heroSubheadline: String(body.heroSubheadline ?? existing.heroSubheadline),
          promoBannerText: String(body.promoBannerText ?? existing.promoBannerText),
          upiId: String(body.upiId ?? existing.upiId),
          razorpayEnabled: typeof body.razorpayEnabled === 'boolean' ? body.razorpayEnabled : existing.razorpayEnabled,
          codEnabled: typeof body.codEnabled === 'boolean' ? body.codEnabled : existing.codEnabled,
          updatedAt: new Date(),
        })
        .where(eq(shopSettings.id, existing.id))
        .returning();

      res.json({ settings: updated });
    } catch (error) {
      console.error('Update settings error:', error);
      res.status(500).json({ error: 'Unable to save settings.' });
    }
  });

  // Super Admin: Manage Admin Users
  app.post('/api/admin/users', requireAuth, requireAdmin, async (req, res) => {
    try {
      const currentAdmin = (req as AuthRequest & { adminUser?: typeof adminUsers.$inferSelect }).adminUser;
      if (currentAdmin?.role !== 'super_admin') {
        res.status(403).json({ error: 'Only the Super Admin can invite new store admins.' });
        return;
      }
      const email = String(req.body?.email ?? '').trim().toLowerCase();
      const displayName = String(req.body?.displayName ?? '').trim() || email.split('@')[0];
      const role = req.body?.role === 'super_admin' ? 'super_admin' : 'shopkeeper';
      if (!email || !email.includes('@')) {
        res.status(400).json({ error: 'Valid Google email is required.' });
        return;
      }

      const [created] = await db
        .insert(adminUsers)
        .values({
          uid: `pending-${crypto.randomUUID()}`,
          email,
          displayName,
          role,
        })
        .returning();
      res.status(201).json({ adminUser: { ...created, createdAt: created.createdAt.toISOString() } });
    } catch (error) {
      console.error('Create admin user error:', error);
      res.status(500).json({ error: 'Unable to add admin user.' });
    }
  });

  app.delete('/api/admin/users/:id', requireAuth, requireAdmin, async (req, res) => {
    try {
      const currentAdmin = (req as AuthRequest & { adminUser?: typeof adminUsers.$inferSelect }).adminUser;
      if (currentAdmin?.role !== 'super_admin') {
        res.status(403).json({ error: 'Only the Super Admin can remove store admins.' });
        return;
      }
      const id = Number(req.params.id);
      if (currentAdmin.id === id) {
        res.status(400).json({ error: 'You cannot remove your own active Super Admin account.' });
        return;
      }
      await db.delete(adminUsers).where(eq(adminUsers.id, id));
      res.json({ deleted: true });
    } catch (error) {
      console.error('Delete admin user error:', error);
      res.status(500).json({ error: 'Unable to remove admin user.' });
    }
  });

  // Vite Middleware (Dev) or Static Assets (Prod)
  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  const port = Number(process.env.PORT) || 3000;
  app.listen(port, '0.0.0.0', () => {
    console.log(`Al-Hafiz Perfume server running on http://0.0.0.0:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
