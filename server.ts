import crypto from 'node:crypto';
import { existsSync } from 'node:fs';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import express, { type Request, type Response } from 'express';
import Razorpay from 'razorpay';
import { and, asc, desc, eq, gte, inArray, ne, sql } from 'drizzle-orm';
import { db } from './src/db/index.ts';
import {
  abandonedCarts,
  adminActivity,
  adminUsers,
  categories,
  communityPosts,
  conciergeFaqs,
  coupons,
  customers,
  enquiries,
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
  stockAlerts,
} from './src/db/schema.ts';
import { ensureSeeded } from './src/db/seed.ts';
import { syncProductVariants } from './src/db/productVariants.ts';
import {
  PAYMENT_EXPIRED,
  recordFailedPayment,
  releaseUnpaidOrders,
  resolveManualHoldMs,
  restoreOrderStock,
  settleCapturedPayment,
} from './src/db/orderLifecycle.ts';
import {
  draftCommunityReply,
  suggestAttarFromPhotoAndNotes,
  transcribeShopkeeperVoice,
  translateProductCopy,
} from './src/lib/gemini.ts';
import { resolveSiteContent, sanitizeSiteContent, type SiteContent } from './src/lib/siteContent.ts';
import { cleanShippingField, phoneMatchesOrder, toPublicTrackedOrder, trackingPhoneKey } from './src/lib/orderTracking.ts';
import { isValidUpiId } from './src/lib/upi.ts';
import { normalizeInternalNote } from './src/lib/orderNotes.ts';
import {
  couponRulesFromRow,
  describeCoupon,
  evaluateCoupon,
  istDateText,
  normalizeCouponCode,
  parseCouponInput,
} from './src/lib/coupons.ts';
import {
  last10Digits,
  MAX_STOCK_UNITS,
  normalizeWhatsappDigits,
  parsePriceCell,
  parseStockCell,
  parseVariantRows,
  pickUniqueSlug,
  skuPart,
  toFiniteNumber,
  type VariantInput,
} from './src/lib/catalogRules.ts';
import {
  calculateOrderTotals,
  lookupIndianPincodeLocation,
} from './src/lib/storeLogic.ts';
import {
  buildDefaultOgImageUrl,
  buildProductOgImageUrl,
  buildSitemapXml,
  escapeHtmlAttr,
  getImageDimensions,
  isSafeHttpUrl,
  parseDataImageUri,
  resolveLocalImageFilename,
  resolveSiteOrigin,
  serializeJsonLd,
  type ImageDimensions,
} from './src/lib/seo.ts';
import {
  clearAdminSessionCookie,
  createAdminSessionToken,
  getAdminCredentials,
  isAdminAuthConfigured,
  isSameSiteOrigin,
  readAdminSession,
  requireAuth,
  setAdminSessionCookie,
  verifyAdminCredentials,
  type AuthRequest,
} from './src/middleware/auth.ts';

import { ensureSchemaUpgrades } from './src/db/upgrade.ts';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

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

/** A URL slug for a new product, taken from its name and never shared with another product. */
async function uniqueProductSlug(name: string): Promise<string> {
  return pickUniqueSlug(slugify(name), async (candidate) => {
    const [taken] = await db.select({ id: products.id }).from(products).where(eq(products.slug, candidate)).limit(1);
    return Boolean(taken);
  });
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
    images: (imgsByProduct.get(p.id) ?? []).filter((img) => !isRemovedBundledPhoto(img.url)),
    variants: varsByProduct.get(p.id) ?? [],
    reviews: revsByProduct.get(p.id) ?? [],
  }));
}

/** The store has one admin account, set by ADMIN_USERNAME and ADMIN_PASSWORD. requireAuth has already checked the session. */
interface StoreAdminUser {
  id: number;
  uid: string;
  email: string;
  displayName: string;
  role: string;
  createdAt: Date;
}

const requireAdmin = (req: AuthRequest, res: Response, next: express.NextFunction) => {
  const session = req.adminSession;
  if (!session) {
    res.status(401).json({ error: 'Admin sign-in required.' });
    return;
  }
  (req as AuthRequest & { adminUser?: StoreAdminUser }).adminUser = {
    id: 0,
    uid: 'store-admin',
    email: '',
    displayName: session.username,
    role: 'super_admin',
    createdAt: new Date(session.iat * 1000),
  };
  next();
};

/** A coupons row as the admin screen sees it. The expiry is a plain India date (YYYY-MM-DD). */
function couponRowToJson(row: typeof coupons.$inferSelect, usage?: { uses: number; discountGiven: number }) {
  return {
    id: row.id,
    code: row.code,
    description: row.description,
    discountType: row.discountType,
    discountValue: row.discountValue,
    minOrderAmount: row.minOrderAmount,
    maxDiscount: row.maxDiscount,
    usageLimit: row.usageLimit,
    expiresOn: row.expiresAt ? istDateText(row.expiresAt) : '',
    onePerPhone: row.onePerPhone,
    firstOrderOnly: row.firstOrderOnly,
    isActive: row.isActive,
    summary: describeCoupon(couponRulesFromRow(row)),
    uses: usage?.uses ?? 0,
    discountGiven: usage?.discountGiven ?? 0,
    createdAt: row.createdAt.toISOString(),
  };
}

/** True when the database refused a row because the value already exists (Postgres error 23505). */
function isUniqueViolation(error: unknown): boolean {
  const direct = (error as { code?: unknown } | null)?.code;
  const nested = (error as { cause?: { code?: unknown } } | null)?.cause?.code;
  return direct === '23505' || nested === '23505';
}

/** Records one staff change in the admin activity log. A failure is logged and never fails the change itself. */
async function recordAdminActivity(req: Request, action: string, summary: string): Promise<void> {
  const actor = (req as AuthRequest).adminSession?.username ?? '';
  try {
    await db.insert(adminActivity).values({
      actor: actor.slice(0, 80),
      action: action.slice(0, 60),
      summary: summary.slice(0, 300),
    });
  } catch (error) {
    console.error('Activity log write failed:', error);
  }
}

/** Admin writes described in plain words. Only the kind of change and the record number are kept, never the submitted values. */
const ADMIN_CHANGE_RULES: Array<{
  method: string;
  pattern: RegExp;
  action: string;
  summary: (id: string) => string;
}> = [
  { method: 'PATCH', pattern: /^\/api\/admin\/orders\/(\d+)\/status$/, action: 'order.status', summary: (id) => `Order #${id} status changed` },
  { method: 'PATCH', pattern: /^\/api\/admin\/orders\/(\d+)\/shipping$/, action: 'order.shipping', summary: (id) => `Order #${id} courier details saved` },
  { method: 'PATCH', pattern: /^\/api\/admin\/orders\/(\d+)\/internal-note$/, action: 'order.note', summary: (id) => `Private note on order #${id} saved` },
  { method: 'PATCH', pattern: /^\/api\/admin\/inventory\/(\d+)$/, action: 'stock.adjust', summary: (id) => `Stock changed for size #${id}` },
  { method: 'POST', pattern: /^\/api\/admin\/products$/, action: 'product.create', summary: () => 'Product added' },
  { method: 'PUT', pattern: /^\/api\/admin\/products\/(\d+)$/, action: 'product.update', summary: (id) => `Product #${id} edited` },
  { method: 'POST', pattern: /^\/api\/admin\/products\/(\d+)\/duplicate$/, action: 'product.duplicate', summary: (id) => `Product #${id} duplicated` },
  { method: 'DELETE', pattern: /^\/api\/admin\/products\/(\d+)$/, action: 'product.delete', summary: (id) => `Product #${id} deleted` },
  { method: 'POST', pattern: /^\/api\/admin\/products\/bulk-import$/, action: 'product.import', summary: () => 'Products imported from a file' },
  { method: 'POST', pattern: /^\/api\/admin\/categories$/, action: 'category.create', summary: () => 'Category added' },
  { method: 'PUT', pattern: /^\/api\/admin\/categories\/(\d+)$/, action: 'category.update', summary: (id) => `Category #${id} edited` },
  { method: 'DELETE', pattern: /^\/api\/admin\/categories\/(\d+)$/, action: 'category.delete', summary: (id) => `Category #${id} deleted` },
  { method: 'POST', pattern: /^\/api\/admin\/community$/, action: 'community.create', summary: () => 'Community post added' },
  { method: 'PATCH', pattern: /^\/api\/admin\/community\/(\d+)$/, action: 'community.update', summary: (id) => `Community post #${id} edited` },
  { method: 'DELETE', pattern: /^\/api\/admin\/community\/(\d+)$/, action: 'community.delete', summary: (id) => `Community post #${id} deleted` },
  { method: 'PATCH', pattern: /^\/api\/admin\/reviews\/(\d+)$/, action: 'review.moderate', summary: (id) => `Review #${id} moderated` },
  { method: 'POST', pattern: /^\/api\/admin\/faqs$/, action: 'faq.create', summary: () => 'Help Chat FAQ added' },
  { method: 'PUT', pattern: /^\/api\/admin\/faqs\/(\d+)$/, action: 'faq.update', summary: (id) => `Help Chat FAQ #${id} edited` },
  { method: 'DELETE', pattern: /^\/api\/admin\/faqs\/(\d+)$/, action: 'faq.delete', summary: (id) => `Help Chat FAQ #${id} deleted` },
  { method: 'PUT', pattern: /^\/api\/admin\/settings$/, action: 'settings.save', summary: () => 'Shop settings saved' },
  { method: 'PATCH', pattern: /^\/api\/admin\/abandoned-carts\/(\d+)$/, action: 'cart.update', summary: (id) => `Abandoned cart #${id} updated` },
];

/** Admin routes that write their own, more specific activity entries, or are not staff changes. */
const ADMIN_LOG_SKIP_PREFIXES = [
  '/api/admin/coupons',
  '/api/admin/stock-alerts',
  '/api/admin/enquiries',
  '/api/admin/login',
  '/api/admin/logout',
];

/** Describes a successful admin write from its method and URL. Returns null for routes that log themselves. */
function describeAdminChange(method: string, rawUrl: string): { action: string; summary: string } | null {
  const [pathOnly = ''] = rawUrl.split('?');
  const path = pathOnly.replace(/\/+$/, '') || '/';
  if (ADMIN_LOG_SKIP_PREFIXES.some((prefix) => path === prefix || path.startsWith(`${prefix}/`))) return null;
  for (const rule of ADMIN_CHANGE_RULES) {
    if (rule.method !== method) continue;
    const match = rule.pattern.exec(path);
    if (match) return { action: rule.action, summary: rule.summary(match[1] ?? '') };
  }
  return { action: 'admin.change', summary: `Changed ${path.replace('/api/admin/', '')}` };
}

class OrderValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'OrderValidationError';
  }
}

// Older product records may point at files here; the store itself ships no photos.
const IMAGES_DIR = path.resolve(__dirname, 'src', 'assets', 'images');

/** A product can still point at one of the demo photos the store used to ship. */
function isRemovedBundledPhoto(url: string): boolean {
  const local = resolveLocalImageFilename(url);
  return local !== null && !existsSync(path.join(IMAGES_DIR, local.filename));
}

interface ResolvedOgImage {
  kind: 'buffer' | 'redirect';
  buffer?: Buffer;
  mimeType: string;
  dimensions: ImageDimensions | null;
  redirectUrl?: string;
}

interface SiteSnapshot {
  shopName: string;
  heroSubheadline: string;
  tagline: string;
  content: SiteContent;
}

// What link previews and site photos need from shop settings. Cached because the
// row can carry photos, and cleared whenever the owner saves anything.
let siteSnapshot: { value: SiteSnapshot; expiresAt: number } | null = null;

function clearSiteSnapshot() {
  siteSnapshot = null;
}

async function loadSiteSnapshot(): Promise<SiteSnapshot> {
  if (siteSnapshot && siteSnapshot.expiresAt > Date.now()) return siteSnapshot.value;
  await ensureSeeded();
  const [row] = await db
    .select({
      shopName: shopSettings.shopName,
      heroSubheadline: shopSettings.heroSubheadline,
      tagline: shopSettings.tagline,
      siteContent: shopSettings.siteContent,
    })
    .from(shopSettings)
    .limit(1);
  const value: SiteSnapshot = {
    shopName: row?.shopName || 'Al-Hafiz Perfume',
    heroSubheadline: row?.heroSubheadline ?? '',
    tagline: row?.tagline ?? '',
    content: resolveSiteContent(row?.siteContent),
  };
  siteSnapshot = { value, expiresAt: Date.now() + 60_000 };
  return value;
}

async function readImageSource(rawUrl: string): Promise<ResolvedOgImage | null> {
  const dataImg = parseDataImageUri(rawUrl);
  if (dataImg) {
    return {
      kind: 'buffer',
      buffer: dataImg.buffer,
      mimeType: dataImg.mimeType,
      dimensions: getImageDimensions(dataImg.buffer, dataImg.mimeType),
    };
  }

  const localImg = resolveLocalImageFilename(rawUrl);
  if (localImg) {
    const resolvedPath = path.resolve(IMAGES_DIR, localImg.filename);
    if (resolvedPath.startsWith(IMAGES_DIR + path.sep)) {
      try {
        const buffer = await fs.readFile(resolvedPath);
        return {
          kind: 'buffer',
          buffer,
          mimeType: localImg.mimeType,
          dimensions: getImageDimensions(buffer, localImg.mimeType),
        };
      } catch {
        return null;
      }
    }
  }

  if (isSafeHttpUrl(rawUrl)) {
    return { kind: 'redirect', mimeType: 'image/jpeg', dimensions: null, redirectUrl: rawUrl };
  }
  return null;
}

/** The share picture for pages without their own photo: the top banner photo, if any. */
async function getDefaultOgImage(): Promise<ResolvedOgImage | null> {
  try {
    const { content } = await loadSiteSnapshot();
    return content.heroImageUrl ? await readImageSource(content.heroImageUrl) : null;
  } catch (err) {
    console.error('Failed to read default OG image:', err);
    return null;
  }
}

async function resolveOgImageAsset(rawUrl?: string | null): Promise<ResolvedOgImage | null> {
  return (rawUrl ? await readImageSource(rawUrl) : null) ?? getDefaultOgImage();
}

// Site photos are served from their own cacheable address so the storefront data stays small.
const SITE_MEDIA = { hero: 'heroImageUrl', gift: 'giftImageUrl', logo: 'logoImageUrl' } as const;

const mediaVersion = (value: string) => crypto.createHash('sha1').update(value).digest('hex').slice(0, 12);

function toPublicSettings<T extends { siteContent: Record<string, unknown>; whatsappNumber: string }>(row: T | undefined) {
  if (!row) return row;
  const siteContent = { ...row.siteContent };
  for (const [key, field] of Object.entries(SITE_MEDIA)) {
    const value = siteContent[field];
    if (typeof value === 'string' && value.startsWith('data:')) {
      siteContent[field] = `/api/site-media/${key}?v=${mediaVersion(value)}`;
    }
  }
  return { ...row, whatsappNumber: normalizeWhatsappDigits(row.whatsappNumber), siteContent };
}

function buildMetaHeadTags(params: {
  title: string;
  desc: string;
  siteName: string;
  url: string;
  ogType: 'website' | 'product';
  ogImage: string;
  ogImageAlt: string;
  ogImageMime?: string | null;
  ogImageDims?: ImageDimensions | null;
  productPrice?: number;
  productInStock?: boolean;
  jsonLd?: unknown;
}): string {
  const isHttps = params.ogImage.startsWith('https://');
  const lines = [
    `<title>${escapeHtmlAttr(params.title)}</title>`,
    `<meta name="description" content="${escapeHtmlAttr(params.desc)}" />`,
    params.url ? `<link rel="canonical" href="${escapeHtmlAttr(params.url)}" />` : '',
    `<meta property="og:site_name" content="${escapeHtmlAttr(params.siteName)}" />`,
    `<meta property="og:title" content="${escapeHtmlAttr(params.title)}" />`,
    `<meta property="og:description" content="${escapeHtmlAttr(params.desc)}" />`,
    `<meta property="og:type" content="${escapeHtmlAttr(params.ogType)}" />`,
    params.url ? `<meta property="og:url" content="${escapeHtmlAttr(params.url)}" />` : '',
    params.ogImage ? `<meta property="og:image" content="${escapeHtmlAttr(params.ogImage)}" />` : '',
    params.ogImage && isHttps ? `<meta property="og:image:secure_url" content="${escapeHtmlAttr(params.ogImage)}" />` : '',
    params.ogImage && params.ogImageMime ? `<meta property="og:image:type" content="${escapeHtmlAttr(params.ogImageMime)}" />` : '',
    params.ogImage && params.ogImageDims ? `<meta property="og:image:width" content="${params.ogImageDims.width}" />` : '',
    params.ogImage && params.ogImageDims ? `<meta property="og:image:height" content="${params.ogImageDims.height}" />` : '',
    params.ogImage ? `<meta property="og:image:alt" content="${escapeHtmlAttr(params.ogImageAlt)}" />` : '',
    params.ogType === 'product' && typeof params.productPrice === 'number'
      ? `<meta property="product:price:amount" content="${params.productPrice}" />`
      : '',
    params.ogType === 'product' && typeof params.productPrice === 'number'
      ? `<meta property="product:price:currency" content="INR" />`
      : '',
    params.ogType === 'product' && typeof params.productInStock === 'boolean'
      ? `<meta property="product:availability" content="${params.productInStock ? 'instock' : 'oos'}" />`
      : '',
    `<meta name="twitter:card" content="summary_large_image" />`,
    `<meta name="twitter:title" content="${escapeHtmlAttr(params.title)}" />`,
    `<meta name="twitter:description" content="${escapeHtmlAttr(params.desc)}" />`,
    params.ogImage ? `<meta name="twitter:image" content="${escapeHtmlAttr(params.ogImage)}" />` : '',
    params.ogImage ? `<meta name="twitter:image:alt" content="${escapeHtmlAttr(params.ogImageAlt)}" />` : '',
    params.jsonLd ? `<script type="application/ld+json">${serializeJsonLd(params.jsonLd)}</script>` : '',
  ];
  return lines.filter(Boolean).join('\n    ');
}

function replaceSeoHeadTags(templateHtml: string, injectedTags: string): string {
  return templateHtml
    .replace(/<title>[\s\S]*?<\/title>/i, '')
    .replace(/<meta[^>]+name="description"[^>]*>/gi, '')
    .replace(/<link[^>]+rel="canonical"[^>]*>/gi, '')
    .replace(/<meta[^>]+property="og:(?:site_name|title|description|image(?::(?:secure_url|type|width|height|alt))?|url|type)"[^>]*>/gi, '')
    .replace(/<meta[^>]+property="product:(?:price:(?:amount|currency)|availability)"[^>]*>/gi, '')
    .replace(/<meta[^>]+name="twitter:(?:card|title|description|image(?::alt)?)"[^>]*>/gi, '')
    .replace('</head>', `    ${injectedTags}\n  </head>`);
}

function cleanProductImageUrl(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const s = raw.trim();
  if (!s) return null;
  if (parseDataImageUri(s, 5 * 1024 * 1024)) return s;
  if (resolveLocalImageFilename(s)) return s;
  if (s.length <= 500 && /^\/assets\/[a-zA-Z0-9/_.-]+$/.test(s) && !s.includes('..')) return s;
  if (s.length <= 1000 && isSafeHttpUrl(s)) return s;
  return null;
}

async function injectSeoMeta(
  templateHtml: string,
  reqPath: string,
  originUrl: string,
): Promise<{ html: string; notFound: boolean }> {
  const base = resolveSiteOrigin(originUrl, process.env.APP_URL);
  const cleanPath = reqPath.split('?')[0];
  const defaultOgUrl = base ? buildDefaultOgImageUrl(base) : '/api/og/default';
  let site: SiteSnapshot;
  try {
    site = await loadSiteSnapshot();
  } catch {
    // Without the database the built-in names still give a usable preview.
    site = { shopName: 'Al-Hafiz Perfume', heroSubheadline: '', tagline: '', content: resolveSiteContent({}) };
  }
  const { shopName, content } = site;
  const defaultImg = await getDefaultOgImage();
  const page = (params: { title: string; desc: string; path: string; alt?: string }) => ({
    html: replaceSeoHeadTags(
      templateHtml,
      buildMetaHeadTags({
        title: params.title,
        desc: params.desc,
        siteName: shopName,
        url: base ? `${base}${params.path}` : '',
        ogType: 'website',
        ogImage: defaultImg ? defaultOgUrl : '',
        ogImageAlt: params.alt ?? params.title,
        ogImageMime: defaultImg?.kind === 'buffer' ? defaultImg.mimeType : null,
        ogImageDims: defaultImg?.dimensions ?? null,
      }),
    ),
    notFound: false,
  });

  if (cleanPath === '/' || cleanPath === '') {
    return page({
      title: content.seoTitle || `${shopName} — Artisanal Arabic Attars & Pure Perfume Oils`,
      desc: (
        content.seoDescription ||
        site.heroSubheadline ||
        site.tagline ||
        'Discover pure aged oud, white musk, Taif rose, and luxury Arabic attar oils crafted for lasting elegance.'
      ).slice(0, 155),
      path: '/',
      alt: `${shopName} — Artisanal Arabic Attars`,
    });
  }

  const policyMeta: Record<string, { title: string; desc: string }> = {
    '/privacy': {
      title: `Privacy Policy — ${shopName}`,
      desc: `How ${shopName} collects, protects, and handles customer data in compliance with the DPDP Act, 2023.`,
    },
    '/refund': {
      title: `Refund, Return & Cancellation Policy — ${shopName}`,
      desc: `Pre-dispatch cancellations, 48-hour damaged/wrong item claims, and 5–7 business day refund timelines at ${shopName}.`,
    },
    '/shipping': {
      title: `Shipping & Delivery Policy — ${shopName}`,
      desc: `Pan-India dispatch timelines, transit estimates, shipping charges, and live order tracking at ${shopName}.`,
    },
    '/terms': {
      title: `Terms of Sale — ${shopName}`,
      desc: `Terms of service, product safety notices, pricing, jurisdiction, and grievance redressal for ${shopName}.`,
    },
  };

  if (policyMeta[cleanPath]) return page({ ...policyMeta[cleanPath], path: cleanPath });

  if (cleanPath === '/about') {
    return page({
      title: `About — ${shopName}`,
      desc: `Learn about ${shopName}, our alcohol-free attar oils, and how to reach our store.`,
      path: '/about',
      alt: `About ${shopName}`,
    });
  }

  if (cleanPath === '/blog' || cleanPath === '/blog/') {
    return page({
      title: `Attar Journal — ${shopName}`,
      desc: (content.blogIntro || 'Practical guides on wearing and caring for attar oils.').slice(0, 155),
      path: '/blog',
      alt: `${shopName} Attar Journal`,
    });
  }

  const blogMatch = cleanPath.match(/^\/blog\/([^/]+)\/?$/);
  if (blogMatch) {
    const post = content.blogPosts.find((entry) => entry.slug === blogMatch[1]);
    if (post) {
      return page({
        title: `${post.title} — ${shopName}`,
        desc: post.description.slice(0, 155),
        path: `/blog/${encodeURIComponent(post.slug)}`,
        alt: post.title,
      });
    }
    return {
      html: replaceSeoHeadTags(
        templateHtml,
        `<title>Article Not Found — ${escapeHtmlAttr(shopName)}</title>\n    <meta name="robots" content="noindex" />`,
      ),
      notFound: true,
    };
  }

  const productMatch = cleanPath.match(/^\/product\/([^/]+)\/?$/);
  if (!productMatch) return { html: templateHtml, notFound: false };

  let slug = productMatch[1];
  try {
    slug = decodeURIComponent(productMatch[1]);
  } catch {
    return {
      html: replaceSeoHeadTags(
        templateHtml,
        `<title>Product Not Found — ${escapeHtmlAttr(shopName)}</title>\n    <meta name="robots" content="noindex" />`,
      ),
      notFound: true,
    };
  }

  try {
    await ensureSeeded();
    const [prod] = await db
      .select()
      .from(products)
      .where(and(eq(products.slug, slug), eq(products.isActive, true)))
      .limit(1);
    if (!prod) {
      return {
        html: replaceSeoHeadTags(
          templateHtml,
          `<title>Product Not Found — ${escapeHtmlAttr(shopName)}</title>\n    <meta name="robots" content="noindex" />`,
        ),
        notFound: true,
      };
    }

    const [imgs, vars] = await Promise.all([
      db.select().from(productImages).where(eq(productImages.productId, prod.id)).orderBy(asc(productImages.sortOrder)),
      db.select().from(productVariants).where(eq(productVariants.productId, prod.id)).orderBy(asc(productVariants.price)),
    ]);

    const minPrice = vars.length > 0 ? Math.min(...vars.map((v) => v.price)) : 0;
    const maxPrice = vars.length > 0 ? Math.max(...vars.map((v) => v.price)) : minPrice;
    const inStock = vars.some((v) => v.stockQuantity > 0);
    const title = `${prod.name} — ₹${minPrice.toLocaleString('en-IN')} | ${shopName}`;
    const desc = (prod.description || `${prod.fragranceFamily} attar oil by ${shopName}.`).slice(0, 155);
    const productUrl = base ? `${base}/product/${encodeURIComponent(prod.slug)}` : `/product/${encodeURIComponent(prod.slug)}`;
    const primaryImgAsset = await resolveOgImageAsset(imgs[0]?.url);
    // A product with no photo of its own, in a shop with no banner photo, has no share picture.
    const ogImage = !primaryImgAsset
      ? ''
      : base
        ? buildProductOgImageUrl(base, prod.slug)
        : `/api/og/product/${encodeURIComponent(prod.slug)}`;
    const ogImageMime = primaryImgAsset?.kind === 'buffer' ? primaryImgAsset.mimeType : null;
    const ogImageDims = primaryImgAsset?.kind === 'buffer' ? primaryImgAsset.dimensions : null;

    const jsonLd = {
      '@context': 'https://schema.org',
      '@type': 'Product',
      name: prod.name,
      description: desc,
      brand: { '@type': 'Brand', name: shopName },
      ...(ogImage ? { image: [ogImage] } : {}),
      ...(vars.length > 1
        ? {
            offers: {
              '@type': 'AggregateOffer',
              priceCurrency: 'INR',
              lowPrice: minPrice,
              highPrice: maxPrice,
              offerCount: vars.length,
              url: productUrl,
              availability: inStock ? 'https://schema.org/InStock' : 'https://schema.org/OutOfStock',
            },
          }
        : {
            offers: {
              '@type': 'Offer',
              priceCurrency: 'INR',
              price: minPrice,
              url: productUrl,
              availability: inStock ? 'https://schema.org/InStock' : 'https://schema.org/OutOfStock',
            },
          }),
    };

    const tags = buildMetaHeadTags({
      title,
      desc,
      siteName: shopName,
      url: productUrl,
      ogType: 'product',
      ogImage,
      ogImageAlt: `${prod.name} — ${shopName}`,
      ogImageMime,
      ogImageDims,
      productPrice: minPrice,
      productInStock: inStock,
      jsonLd,
    });
    return { html: replaceSeoHeadTags(templateHtml, tags), notFound: false };
  } catch (err) {
    console.error('SEO meta injection error:', err);
    return { html: templateHtml, notFound: false };
  }
}

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);

  // Bring an older database up to date. Requests that need it wait through ensureSeeded().
  void ensureSchemaUpgrades();

  // Defensive security headers (iframe-compatible for AI Studio preview)
  const isProduction = process.env.NODE_ENV === 'production';
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(self), geolocation=()');
    if (isProduction) {
      res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
    }
    const csp = [
      "default-src 'self'",
      "script-src 'self' 'unsafe-inline' https://checkout.razorpay.com",
      "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
      "font-src 'self' data: https://fonts.gstatic.com",
      "img-src 'self' data: blob: https:",
      "connect-src 'self' https://api.razorpay.com https://lumberjack.razorpay.com https://*.googleapis.com wss:",
      "frame-src 'self' https://api.razorpay.com https://checkout.razorpay.com",
      "object-src 'none'",
      "base-uri 'self'",
    ].join('; ');
    res.setHeader('Content-Security-Policy', csp);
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

  // Periodically cancel unpaid orders (see releaseUnpaidOrders for the hold times) and restore stock
  const manualHoldMs = resolveManualHoldMs(process.env.UNPAID_ORDER_HOLD_HOURS);
  const releaseAbandonedOrders = async () => {
    try {
      const released = await releaseUnpaidOrders(db, manualHoldMs);
      if (released > 0) console.log(`Cancelled ${released} unpaid order(s) and restored their stock.`);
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
            const outcome = await settleCapturedPayment(db, ord.id, paymentEntity.id);
            if (outcome === 'refund_due') {
              console.warn(`Order ${ord.orderCode} was paid but is cancelled. Refund or reopen it.`);
            }
          }
        } else if (event.event === 'payment.failed') {
          await recordFailedPayment(db, ord.id, paymentEntity.id);
        }

        res.json({ received: true });
      } catch (error) {
        console.error('Razorpay webhook error:', error);
        res.status(500).json({ error: 'Webhook processing failed.' });
      }
    },
  );

  // Scope larger JSON limits only to admin/AI upload routes; keep public routes tight.
  app.use(['/api/admin', '/api/ai'], express.json({ limit: '15mb' }));
  app.use(express.json({ limit: '100kb' }));

  app.get('/favicon.ico', (_req, res) => {
    res.setHeader('Content-Type', 'image/svg+xml');
    res.setHeader('Cache-Control', 'public, max-age=86400');
    res.sendFile(path.resolve(__dirname, 'public', 'favicon.svg'));
  });

  // Dedicated Open Graph image endpoints (works in dev & prod, including base64 uploads)
  app.get('/api/og/default', async (_req, res) => {
    const asset = await getDefaultOgImage();
    if (asset?.kind === 'redirect' && asset.redirectUrl) {
      res.setHeader('Cache-Control', 'public, max-age=300');
      res.redirect(302, asset.redirectUrl);
      return;
    }
    if (!asset?.buffer) {
      res.status(404).end();
      return;
    }
    res.setHeader('Content-Type', asset.mimeType);
    res.setHeader('Cache-Control', 'public, max-age=300, stale-while-revalidate=86400');
    res.send(asset.buffer);
  });

  app.get('/api/site-media/:key', async (req, res) => {
    try {
      const key = String(req.params.key);
      if (!Object.hasOwn(SITE_MEDIA, key)) {
        res.status(404).end();
        return;
      }
      const field = SITE_MEDIA[key as keyof typeof SITE_MEDIA];
      const wanted = String(req.query.v ?? '');
      let value = (await loadSiteSnapshot()).content[field];
      // Another server instance may have saved a newer photo. Re-read at most every 5 seconds,
      // so made-up version numbers cannot force a database read on every request.
      if (mediaVersion(value) !== wanted && (siteSnapshot?.expiresAt ?? 0) - Date.now() < 55_000) {
        clearSiteSnapshot();
        value = (await loadSiteSnapshot()).content[field];
      }
      const asset = value ? await readImageSource(value) : null;
      if (asset?.kind === 'redirect' && asset.redirectUrl) {
        res.redirect(302, asset.redirectUrl);
        return;
      }
      if (!asset?.buffer) {
        res.status(404).end();
        return;
      }
      res.setHeader('Content-Type', asset.mimeType);
      res.setHeader(
        'Cache-Control',
        mediaVersion(value) === wanted ? 'public, max-age=31536000, immutable' : 'no-cache',
      );
      res.send(asset.buffer);
    } catch (err) {
      console.error('Site photo error:', err);
      res.status(500).end();
    }
  });

  app.get('/api/og/product/:slug', async (req, res) => {
    try {
      await ensureSeeded();
      const rawSlug = String(req.params.slug || '').trim();
      if (!rawSlug || rawSlug.length > 200) {
        res.status(404).end();
        return;
      }
      const [prod] = await db
        .select({ id: products.id })
        .from(products)
        .where(and(eq(products.slug, rawSlug), eq(products.isActive, true)))
        .limit(1);
      if (!prod) {
        res.status(404).end();
        return;
      }

      const [primaryImg] = await db
        .select({ url: productImages.url })
        .from(productImages)
        .where(eq(productImages.productId, prod.id))
        .orderBy(asc(productImages.sortOrder))
        .limit(1);

      const asset = await resolveOgImageAsset(primaryImg?.url);
      if (!asset) {
        res.status(404).end();
        return;
      }
      if (asset.kind === 'redirect' && asset.redirectUrl) {
        res.setHeader('Cache-Control', 'public, max-age=3600');
        res.redirect(302, asset.redirectUrl);
        return;
      }
      if (!asset.buffer) {
        res.status(404).end();
        return;
      }
      res.setHeader('Content-Type', asset.mimeType);
      res.setHeader('Cache-Control', 'public, max-age=86400, stale-while-revalidate=604800');
      res.send(asset.buffer);
    } catch (err) {
      console.error('OG product image error:', err);
      res.status(500).end();
    }
  });

  // Short-lived in-memory caches (cleared immediately on admin writes)
  let storefrontCache: { payload: Record<string, unknown>; expiresAt: number } | null = null;
  let sitemapCache: { xml: string; base: string; expiresAt: number } | null = null;
  const invalidateStorefrontCache = () => {
    storefrontCache = null;
    sitemapCache = null;
    clearSiteSnapshot();
  };

  // SEO: Dynamic Robots.txt & XML Image Sitemap
  app.get('/robots.txt', (req, res) => {
    const reqOrigin = `${req.protocol}://${req.get('host')}`;
    const base = resolveSiteOrigin(reqOrigin, process.env.APP_URL);
    res.type('text/plain').send(
      `User-agent: *\nAllow: /\nAllow: /api/og/\nDisallow: /api/admin/\n${base ? `Sitemap: ${base}/sitemap.xml\n` : ''}`,
    );
  });

  app.get('/sitemap.xml', async (req, res) => {
    try {
      const reqOrigin = `${req.protocol}://${req.get('host')}`;
      const base = resolveSiteOrigin(reqOrigin, process.env.APP_URL) || 'https://alhafizperfume.in';
      const now = Date.now();
      if (sitemapCache && sitemapCache.base === base && sitemapCache.expiresAt > now) {
        res.setHeader('Cache-Control', 'public, max-age=300');
        res.type('application/xml').send(sitemapCache.xml);
        return;
      }

      await ensureSeeded();
      const [activeProds, site] = await Promise.all([
        db
          .select({
            id: products.id,
            slug: products.slug,
            name: products.name,
            updatedAt: products.updatedAt,
          })
          .from(products)
          .where(eq(products.isActive, true))
          .orderBy(desc(products.updatedAt)),
        loadSiteSnapshot(),
      ]);

      const prodIds = activeProds.map((p) => p.id);
      const imageRows =
        prodIds.length > 0
          ? await db
              .select({ productId: productImages.productId, url: productImages.url })
              .from(productImages)
              .where(inArray(productImages.productId, prodIds))
              .orderBy(asc(productImages.sortOrder))
          : [];

      const imgsByProduct = new Map<number, string[]>();
      for (const row of imageRows) {
        if (isRemovedBundledPhoto(row.url)) continue;
        const list = imgsByProduct.get(row.productId) ?? [];
        list.push(row.url);
        imgsByProduct.set(row.productId, list);
      }

      const xml = buildSitemapXml({
        base,
        shopName: site.shopName,
        includeDefaultImage: Boolean(site.content.heroImageUrl),
        contentPaths: [
          '/about',
          ...(site.content.blogPosts.length > 0
            ? ['/blog', ...site.content.blogPosts.map((post) => `/blog/${post.slug}`)]
            : []),
        ],
        products: activeProds.map((p) => ({
          slug: p.slug,
          name: p.name,
          updatedAt: p.updatedAt,
          imageUrls: imgsByProduct.get(p.id) ?? [],
        })),
      });

      sitemapCache = { xml, base, expiresAt: now + 5 * 60_000 };
      res.setHeader('Cache-Control', 'public, max-age=300');
      res.type('application/xml').send(xml);
    } catch (err) {
      console.error('Sitemap generation error:', err);
      res.status(500).send('');
    }
  });
  app.use('/api/admin', (req, res, next) => {
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      res.on('finish', () => {
        if (res.statusCode >= 200 && res.statusCode < 300) {
          invalidateStorefrontCache();
          const change = describeAdminChange(req.method, req.originalUrl);
          if (change) void recordAdminActivity(req, change.action, change.summary);
        }
      });
    }
    next();
  });

  // Health check for uptime monitors. It reports only whether the database answers, and never
  // shows internal details or error text.
  app.get('/api/health', async (_req, res) => {
    res.set('Cache-Control', 'no-store');
    let timer: ReturnType<typeof setTimeout> | undefined;
    let database: 'ok' | 'unavailable' = 'ok';
    try {
      await Promise.race([
        db.execute(sql`select 1`),
        new Promise((_resolve, reject) => {
          timer = setTimeout(() => reject(new Error('Database check timed out.')), 3000);
        }),
      ]);
    } catch {
      database = 'unavailable';
    } finally {
      if (timer) clearTimeout(timer);
    }
    res.status(database === 'ok' ? 200 : 503).json({
      status: database === 'ok' ? 'ok' : 'degraded',
      database,
      checkedAt: new Date().toISOString(),
    });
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
      const [settingsRows, allCats, posts, activeFaqs, salesRows, approvedReviewsRows] = await Promise.all([
        db.select().from(shopSettings).limit(1),
        db.select().from(categories).orderBy(asc(categories.displayOrder), asc(categories.id)),
        db
          .select()
          .from(communityPosts)
          .where(eq(communityPosts.isApproved, true))
          .orderBy(desc(communityPosts.createdAt)),
        db
          .select()
          .from(conciergeFaqs)
          .where(eq(conciergeFaqs.isActive, true))
          .orderBy(asc(conciergeFaqs.sortOrder), asc(conciergeFaqs.id)),
        db
          .select({
            productId: orderItems.productId,
            qtySold: sql<number>`COALESCE(SUM(${orderItems.quantity}), 0)::int`,
          })
          .from(orderItems)
          .innerJoin(orders, eq(orderItems.orderId, orders.id))
          .where(ne(orders.orderStatus, 'Cancelled'))
          .groupBy(orderItems.productId)
          .orderBy(desc(sql`COALESCE(SUM(${orderItems.quantity}), 0)`))
          .limit(12),
        db
          .select()
          .from(reviews)
          .where(eq(reviews.isApproved, true))
          .orderBy(desc(reviews.createdAt))
          .limit(6),
      ]);
      const hydratedProducts = await getHydratedProducts(false, allCats);
      const activeProductById = new Map(hydratedProducts.map((p) => [p.id, p]));
      const bestSellerProductIds = salesRows
        .map((r) => r.productId)
        .filter((id): id is number => typeof id === 'number' && activeProductById.has(id))
        .slice(0, 4);

      const latestReviews = approvedReviewsRows
        .map((r) => {
          const prod = activeProductById.get(r.productId);
          return {
            ...r,
            createdAt: r.createdAt.toISOString(),
            productName: prod?.name ?? 'Attar Oil',
            productSlug: prod?.slug ?? '',
          };
        })
        .slice(0, 3);

      const payload = {
        settings: toPublicSettings(settingsRows[0]),
        categories: allCats,
        products: hydratedProducts,
        bestSellerProductIds,
        latestReviews,
        faqs: activeFaqs.map((f) => ({
          id: f.id,
          keywords: f.keywords,
          answerEn: f.answerEn,
          answerHi: f.answerHi,
          answerGu: f.answerGu,
          sortOrder: f.sortOrder,
          isActive: f.isActive,
        })),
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

  // Indian Pincode -> City/State lookup for faster mobile checkout
  app.get('/api/pincode/:pin', (req, res) => {
    const pin = String(req.params.pin || '').replace(/\D/g, '');
    if (!/^\d{6}$/.test(pin) || pin.startsWith('0')) {
      res.status(400).json({ error: 'Enter a valid 6-digit Indian pincode.' });
      return;
    }
    const match = lookupIndianPincodeLocation(pin);
    if (!match) {
      res.status(404).json({ error: 'Pincode location not found. Please type your city and state.' });
      return;
    }
    res.setHeader('Cache-Control', 'public, max-age=86400');
    res.json({ pincode: pin, city: match.city, state: match.state });
  });

  // Early Abandoned-Cart Capture (for WhatsApp recovery of incomplete checkouts)
  app.post('/api/cart/capture', rateLimit('cart-capture', 20), async (req, res) => {
    try {
      const rawPhone = String(req.body?.customerPhone ?? '').replace(/\D/g, '');
      if (rawPhone.length < 10 || rawPhone.length > 15) {
        res.status(400).json({ error: 'Valid mobile number required.' });
        return;
      }
      const phone10 = last10Digits(rawPhone);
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
        .where(and(sql`RIGHT(${abandonedCarts.customerPhone}, 10) = ${phone10}`, eq(abandonedCarts.status, 'open')))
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
          customerPhone: phone10,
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

  // Back-in-stock: a shopper asks to be told when a sold-out size is back. The shop messages them by hand.
  app.post('/api/stock-alerts', rateLimit('stock-alert', 10), async (req, res) => {
    try {
      const variantId = Number(req.body?.variantId);
      const customerName = String(req.body?.customerName ?? '').trim().replace(/\s+/g, ' ').slice(0, 80);
      const phoneDigits = String(req.body?.customerPhone ?? '').replace(/\D/g, '');
      if (!Number.isInteger(variantId) || variantId <= 0) {
        res.status(400).json({ error: 'Choose the size you would like to hear about.' });
        return;
      }
      if (phoneDigits.length < 10 || phoneDigits.length > 15) {
        res.status(400).json({ error: 'Please enter a valid 10-digit mobile number.' });
        return;
      }
      const [variant] = await db
        .select({
          productId: productVariants.productId,
          stockQuantity: productVariants.stockQuantity,
          isActive: products.isActive,
        })
        .from(productVariants)
        .innerJoin(products, eq(products.id, productVariants.productId))
        .where(eq(productVariants.id, variantId));
      if (!variant || !variant.isActive) {
        res.status(404).json({ error: 'That size is no longer available.' });
        return;
      }
      if (variant.stockQuantity > 0) {
        res.status(409).json({ error: 'That size is in stock now. You can add it to your bag.' });
        return;
      }
      await db
        .insert(stockAlerts)
        .values({ productId: variant.productId, variantId, customerName, customerPhone: phoneDigits.slice(-10) })
        .onConflictDoNothing();
      res.status(201).json({
        saved: true,
        message: 'Thank you. We will message you on WhatsApp when this size is back in stock.',
      });
    } catch (error) {
      console.error('Back-in-stock request error:', error);
      res.status(500).json({ error: 'Unable to save your request right now. Please try again.' });
    }
  });

  // Wholesale, gifting and general enquiries from the website. A hidden "website" field catches simple
  // bots: when it is filled in, the enquiry is thrown away and the visitor still sees a thank-you.
  const ENQUIRY_KINDS = ['wholesale', 'gifting', 'general'];
  app.post('/api/enquiries', rateLimit('enquiry', 5), async (req, res) => {
    try {
      if (String(req.body?.website ?? '').trim()) {
        res.status(201).json({ saved: true, message: 'Thank you. We will get back to you on WhatsApp.' });
        return;
      }
      const kindRaw = String(req.body?.kind ?? '');
      const kind = ENQUIRY_KINDS.includes(kindRaw) ? kindRaw : 'general';
      const name = String(req.body?.name ?? '').trim().replace(/\s+/g, ' ').slice(0, 80);
      const phoneDigits = String(req.body?.phone ?? '').replace(/\D/g, '');
      const city = String(req.body?.city ?? '').trim().replace(/\s+/g, ' ').slice(0, 60);
      const message = String(req.body?.message ?? '').trim().slice(0, 1000);
      if (name.length < 2) {
        res.status(400).json({ error: 'Please enter your name.' });
        return;
      }
      if (phoneDigits.length < 10 || phoneDigits.length > 15) {
        res.status(400).json({ error: 'Please enter a valid 10-digit mobile number.' });
        return;
      }
      if (message.length < 10) {
        res.status(400).json({ error: 'Please tell us a little more about what you need (at least 10 characters).' });
        return;
      }
      await db.insert(enquiries).values({ kind, name, phone: phoneDigits.slice(-10), city, message });
      res.status(201).json({ saved: true, message: 'Thank you. We have your enquiry and will get back to you on WhatsApp.' });
    } catch (error) {
      console.error('Enquiry error:', error);
      res.status(500).json({ error: 'Unable to send your enquiry right now. Please try again.' });
    }
  });

  // Checks a discount code against the shopper's bag before checkout, so the page can show the saving.
  // Prices come from the database, never from the browser. A code that does not work returns 200 with
  // valid:false and the reason, so the page can show it. The order route checks the code again.
  app.post('/api/coupons/validate', rateLimit('coupon-check', 30), async (req, res) => {
    try {
      const code = normalizeCouponCode(req.body?.code);
      if (!code) {
        res.status(400).json({ error: 'Enter a coupon code.' });
        return;
      }
      const phoneDigits = String(req.body?.customerPhone ?? '').replace(/\D/g, '');
      const phoneTail = phoneDigits.length >= 10 ? phoneDigits.slice(-10) : '';
      const rawItems = Array.isArray(req.body?.items) ? req.body.items : [];
      if (rawItems.length === 0 || rawItems.length > 50) {
        res.status(400).json({ error: 'Your shopping bag is empty.' });
        return;
      }
      const quantityByVariant = new Map<number, number>();
      for (const reqItem of rawItems) {
        const variantId = Number(reqItem?.variantId);
        const quantity = Math.floor(Number(reqItem?.quantity));
        if (!Number.isInteger(variantId) || variantId <= 0 || !Number.isInteger(quantity) || quantity <= 0 || quantity > 50) {
          res.status(400).json({ error: 'Invalid item in your bag.' });
          return;
        }
        quantityByVariant.set(variantId, (quantityByVariant.get(variantId) ?? 0) + quantity);
      }

      const variantRows = await db
        .select({ id: productVariants.id, price: productVariants.price })
        .from(productVariants)
        .where(inArray(productVariants.id, [...quantityByVariant.keys()]));
      const priceByVariant = new Map(variantRows.map((row) => [row.id, row.price]));
      let subtotal = 0;
      for (const [variantId, quantity] of quantityByVariant.entries()) {
        const price = priceByVariant.get(variantId);
        if (price === undefined) {
          res.status(400).json({ error: 'One of the sizes in your bag is no longer available.' });
          return;
        }
        subtotal += price * quantity;
      }

      const [couponRow] = await db.select().from(coupons).where(eq(coupons.code, code));
      const [usage] = await db
        .select({ total: sql<number>`count(*)::int` })
        .from(orders)
        .where(and(eq(orders.couponCode, code), ne(orders.orderStatus, 'Cancelled')));
      let usedByPhone = 0;
      if (couponRow?.onePerPhone && phoneTail) {
        const [phoneUsage] = await db
          .select({ total: sql<number>`count(*)::int` })
          .from(orders)
          .where(
            and(
              eq(orders.couponCode, code),
              ne(orders.orderStatus, 'Cancelled'),
              sql`RIGHT(REGEXP_REPLACE(${orders.customerPhone}, '\\D', '', 'g'), 10) = ${phoneTail}`,
            ),
          );
        usedByPhone = phoneUsage?.total ?? 0;
      }
      // A first-order-only code is checked against earlier orders from this phone number.
      let previousOrders = 0;
      if (couponRow?.firstOrderOnly && phoneTail) {
        const [phoneOrders] = await db
          .select({ total: sql<number>`count(*)::int` })
          .from(orders)
          .where(
            and(
              ne(orders.orderStatus, 'Cancelled'),
              sql`RIGHT(REGEXP_REPLACE(${orders.customerPhone}, '\\D', '', 'g'), 10) = ${phoneTail}`,
            ),
          );
        previousOrders = phoneOrders?.total ?? 0;
      }
      const decision = evaluateCoupon(couponRow ? couponRulesFromRow(couponRow) : null, {
        subtotal,
        now: new Date(),
        redemptions: usage?.total ?? 0,
        redemptionsFromPhone: usedByPhone,
        previousOrders,
        phoneKnown: phoneTail !== '',
      });
      if (!decision.ok || !couponRow) {
        res.json({ valid: false, reason: decision.ok ? 'That coupon code is not valid.' : decision.reason });
        return;
      }
      res.json({
        valid: true,
        code: couponRow.code,
        description: describeCoupon(couponRulesFromRow(couponRow)),
        subtotal,
        discountAmount: decision.discountAmount,
      });
    } catch (error) {
      console.error('Coupon check error:', error);
      res.status(500).json({ error: 'Unable to check this coupon right now. Please try again.' });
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
      const giftWrapEnabled = Boolean(body.giftWrapEnabled);
      const rawOrderNotes = String(body.orderNotes ?? '').trim();
      const orderNotes = (
        giftWrapEnabled && !rawOrderNotes.includes('[Luxury Velvet Gift-Wrap')
          ? [`[Luxury Velvet Gift-Wrap (+₹100)]`, rawOrderNotes].filter(Boolean).join('\n')
          : rawOrderNotes
      ).slice(0, 500);
      const paymentMethodRaw = String(body.paymentMethod ?? 'RAZORPAY').toUpperCase();
      const paymentMethod =
        paymentMethodRaw === 'UPI' || paymentMethodRaw === 'RAZORPAY' || paymentMethodRaw === 'COD'
          ? paymentMethodRaw
          : 'RAZORPAY';
      const upiReference = String(body.upiReference ?? '').trim().slice(0, 120);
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
      if (paymentMethod === 'RAZORPAY' && !(process.env.RAZORPAY_KEY_ID && process.env.RAZORPAY_KEY_SECRET)) {
        // Refuse before any stock is taken, so no order is held while Razorpay is not set up.
        res.status(400).json({ error: 'Online payment is not set up yet. Please try again later.' });
        return;
      }
      if (
        paymentMethod === 'UPI' &&
        !String(settingsRow?.upiId ?? '').trim() &&
        !String(settingsRow?.upiQrImageUrl ?? '').trim()
      ) {
        res.status(400).json({ error: 'UPI Direct is temporarily unavailable because the store UPI ID / QR code has not been configured yet. Please use Razorpay Online.' });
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
            throw new OrderValidationError('One of the selected sizes is no longer available.');
          }
          const [prod] = await tx.select().from(products).where(eq(products.id, variant.productId));
          if (!prod || !prod.isActive) {
            throw new OrderValidationError('A product in your bag is currently unavailable.');
          }

          // Atomic conditional decrement prevents concurrent overselling
          const [decremented] = await tx
            .update(productVariants)
            .set({ stockQuantity: sql`${productVariants.stockQuantity} - ${quantity}` })
            .where(and(eq(productVariants.id, variantId), gte(productVariants.stockQuantity, quantity)))
            .returning({ id: productVariants.id });

          if (!decremented) {
            throw new OrderValidationError(`Insufficient stock for ${prod.name} (${variant.sizeLabel}). Only ${variant.stockQuantity} left.`);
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

        // Discount code. The coupon row is locked until this transaction ends, so two orders cannot both
        // take the last use. Uses are counted from live orders (cancelled orders do not count), so the
        // count cannot drift. A refusal throws, which rolls back the stock taken above.
        let discountAmount = 0;
        let appliedCouponCode = '';
        const couponInput = normalizeCouponCode(body.couponCode);
        if (couponInput) {
          const [couponRow] = await tx.select().from(coupons).where(eq(coupons.code, couponInput)).for('update');
          const phoneTailForCoupon = customerPhone.replace(/\D/g, '').slice(-10);
          const [usage] = await tx
            .select({ total: sql<number>`count(*)::int` })
            .from(orders)
            .where(and(eq(orders.couponCode, couponInput), ne(orders.orderStatus, 'Cancelled')));
          let usedByPhone = 0;
          if (couponRow?.onePerPhone) {
            const [phoneUsage] = await tx
              .select({ total: sql<number>`count(*)::int` })
              .from(orders)
              .where(
                and(
                  eq(orders.couponCode, couponInput),
                  ne(orders.orderStatus, 'Cancelled'),
                  sql`RIGHT(REGEXP_REPLACE(${orders.customerPhone}, '\\D', '', 'g'), 10) = ${phoneTailForCoupon}`,
                ),
              );
            usedByPhone = phoneUsage?.total ?? 0;
          }
          // Earlier orders from this phone number, for a first-order-only code. This order is not inserted yet.
          let previousOrders = 0;
          if (couponRow?.firstOrderOnly) {
            const [phoneOrders] = await tx
              .select({ total: sql<number>`count(*)::int` })
              .from(orders)
              .where(
                and(
                  ne(orders.orderStatus, 'Cancelled'),
                  sql`RIGHT(REGEXP_REPLACE(${orders.customerPhone}, '\\D', '', 'g'), 10) = ${phoneTailForCoupon}`,
                ),
              );
            previousOrders = phoneOrders?.total ?? 0;
          }
          const decision = evaluateCoupon(couponRow ? couponRulesFromRow(couponRow) : null, {
            subtotal,
            now: new Date(),
            redemptions: usage?.total ?? 0,
            redemptionsFromPhone: usedByPhone,
            previousOrders,
            phoneKnown: phoneTailForCoupon.length === 10,
          });
          if (!decision.ok) {
            throw new OrderValidationError(decision.reason);
          }
          discountAmount = decision.discountAmount;
          appliedCouponCode = couponInput;
        }

        const totals = calculateOrderTotals({
          subtotal,
          discountAmount,
          freeDeliveryThreshold: settingsRow?.freeDeliveryThreshold ?? 0,
          standardDeliveryCharge: settingsRow?.standardDeliveryCharge ?? 100,
          giftWrapEnabled,
        });
        const deliveryCharge = totals.deliveryCharge;
        const totalAmount = totals.totalAmount;

        // Mark any open abandoned cart for this mobile number as recovered
        const normalizedPhone = customerPhone.replace(/\D/g, '');
        if (normalizedPhone.length >= 10) {
          await tx
            .update(abandonedCarts)
            .set({ status: 'recovered', updatedAt: new Date() })
            .where(
              and(
                sql`RIGHT(${abandonedCarts.customerPhone}, 10) = ${last10Digits(normalizedPhone)}`,
                eq(abandonedCarts.status, 'open'),
              ),
            );
        }

        const phoneTail10 = normalizedPhone.length >= 10 ? normalizedPhone.slice(-10) : normalizedPhone;
        const existingCust = await tx
          .select()
          .from(customers)
          .where(sql`RIGHT(REGEXP_REPLACE(${customers.phone}, '\\D', '', 'g'), 10) = ${phoneTail10}`);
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
      if (error instanceof OrderValidationError) {
        res.status(400).json({ error: error.message });
        return;
      }
      console.error('Order placement failed:', error);
      res.status(500).json({ error: 'Unable to place your order right now. Please try again.' });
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
        console.error('Razorpay checkout skipped: RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET are not set on the server.');
        res.status(503).json({
          error: 'Online card and UPI payment is not available right now. Please choose UPI Direct, or try again later.',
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
        console.error('Razorpay rejected the server keys. Check RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET in Settings > Secrets.');
        res.status(503).json({
          error: 'Online payment could not be started right now. Please choose UPI Direct, or try again later.',
        });
        return;
      }
      res.status(500).json({
        error: 'Online payment could not be started right now. Please try again in a moment, or choose UPI Direct.',
      });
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
        console.error('Razorpay verify skipped: RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET are not set on the server.');
        res.status(503).json({
          error: 'Online payment is not available right now. Please choose UPI Direct, or try again later.',
        });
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
      const inactiveOrderError = `Payment received, but order ${ord.orderCode} is cancelled. Please do not pay again. Contact us with this order ID for a refund or to restore the order.`;
      if (ord.paymentStatus === 'paid' && paymentRecord.signatureVerified) {
        if (paymentRecord.providerPaymentId === razorpayPaymentId) {
          if (ord.orderStatus === 'Cancelled') {
            res.status(409).json({ error: inactiveOrderError });
            return;
          }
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
        await recordFailedPayment(db, ord.id);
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
        await recordFailedPayment(db, ord.id, razorpayPaymentId);
        res.status(400).json({ error: 'Payment amount or order details could not be verified with Razorpay.' });
        return;
      }

      if (rzpPayment.status === 'authorized') {
        await razorpay.payments.capture(razorpayPaymentId, expectedPaise, 'INR');
      } else if (rzpPayment.status !== 'captured') {
        await recordFailedPayment(db, ord.id, razorpayPaymentId);
        res.status(400).json({ error: 'Payment was not captured by Razorpay.' });
        return;
      }

      const outcome = await settleCapturedPayment(db, ord.id, razorpayPaymentId);
      if (outcome !== 'confirmed') {
        res.status(409).json({ error: inactiveOrderError });
        return;
      }

      res.json({ verified: true, orderCode: ord.orderCode });
    } catch (error) {
      console.error('Razorpay verify error:', error);
      res.status(500).json({ error: 'Unable to verify payment signature.' });
    }
  });

  // Lookup Order Status by Order Code & Phone (Rate-limited & PII-minimized). The phone number
  // comes in the POST body, never the URL, so it stays out of hosting access logs.
  app.post('/api/orders/track', rateLimit('orders-track', 20), async (req, res) => {
    try {
      const code = String(req.body?.code ?? '').trim().toUpperCase();
      const phone = String(req.body?.phone ?? '');
      if (!code || trackingPhoneKey(phone) === '') {
        res.status(400).json({ error: 'Provide both Order ID and your 10-digit mobile number.' });
        return;
      }

      const [ord] = await db.select().from(orders).where(eq(orders.orderCode, code));
      if (!ord || !phoneMatchesOrder(ord.customerPhone, phone)) {
        res.status(404).json({ error: 'No matching order found for those details.' });
        return;
      }

      const items = await db.select().from(orderItems).where(eq(orderItems.orderId, ord.id));
      res.json({ order: toPublicTrackedOrder(ord, items) });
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

  // ==================== ADMIN SIGN-IN (username and password) ====================

  const ADMIN_NOT_CONFIGURED_MSG =
    'Admin sign-in is not set up yet. Add ADMIN_USERNAME and ADMIN_PASSWORD in your environment settings.';
  const LOGIN_LOCKED_MSG = 'Too many attempts. Try again in 15 minutes.';
  const LOGIN_MAX_ATTEMPTS = 5;
  const LOGIN_WINDOW_MS = 15 * 60 * 1000;
  const LOGIN_LOCKOUT_MS = 15 * 60 * 1000;
  const loginAttempts = new Map<string, { count: number; firstAttemptAt: number; lockedUntil: number }>();
  // Forget attempt records once their window and any lockout have passed, so memory cannot grow without limit.
  const loginSweepTimer = setInterval(() => {
    const now = Date.now();
    for (const [ip, entry] of loginAttempts.entries()) {
      if (entry.lockedUntil <= now && now - entry.firstAttemptAt > LOGIN_WINDOW_MS) loginAttempts.delete(ip);
    }
  }, 10 * 60_000);
  loginSweepTimer.unref();

  app.get('/api/admin/session', (req, res) => {
    const configured = isAdminAuthConfigured();
    const session = configured ? readAdminSession(req) : null;
    res.setHeader('Cache-Control', 'no-store');
    res.json({
      configured,
      authenticated: Boolean(session),
      username: session?.username,
    });
  });

  app.post('/api/admin/login', (req, res) => {
    if (!req.is('application/json') || !req.body || typeof req.body !== 'object' || Array.isArray(req.body)) {
      res.status(415).json({ error: 'JSON request body required.' });
      return;
    }
    if (!isSameSiteOrigin(req)) {
      res.status(403).json({ error: 'Blocked: this request did not come from this site.' });
      return;
    }
    if (!isAdminAuthConfigured()) {
      res.status(503).json({ error: ADMIN_NOT_CONFIGURED_MSG });
      return;
    }
    const ip = req.ip || req.socket.remoteAddress || 'unknown';
    const now = Date.now();
    const existing = loginAttempts.get(ip);
    if (existing && existing.lockedUntil > now) {
      res.status(429).json({ error: LOGIN_LOCKED_MSG });
      return;
    }
    const username = typeof req.body.username === 'string' ? req.body.username.trim() : '';
    const password = typeof req.body.password === 'string' ? req.body.password : '';
    if (!verifyAdminCredentials(username, password)) {
      let entry = existing;
      if (!entry || (entry.lockedUntil > 0 && entry.lockedUntil <= now) || now - entry.firstAttemptAt > LOGIN_WINDOW_MS) {
        entry = { count: 0, firstAttemptAt: now, lockedUntil: 0 };
      }
      entry.count += 1;
      if (entry.count >= LOGIN_MAX_ATTEMPTS) {
        entry.lockedUntil = now + LOGIN_LOCKOUT_MS;
        loginAttempts.set(ip, entry);
        res.status(429).json({ error: LOGIN_LOCKED_MSG });
        return;
      }
      loginAttempts.set(ip, entry);
      res.status(401).json({ error: 'Invalid username or password.' });
      return;
    }
    loginAttempts.delete(ip);
    const creds = getAdminCredentials();
    if (!creds) {
      res.status(503).json({ error: ADMIN_NOT_CONFIGURED_MSG });
      return;
    }
    setAdminSessionCookie(res, createAdminSessionToken(creds.username), req.secure);
    res.json({ ok: true, username: creds.username });
  });

  app.post('/api/admin/logout', (req, res) => {
    if (!isSameSiteOrigin(req)) {
      res.status(403).json({ error: 'Blocked: this request did not come from this site.' });
      return;
    }
    clearAdminSessionCookie(res, req.secure);
    res.json({ ok: true });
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
        allReviews,
        allPosts,
        allCustomers,
        allAdmins,
        allPayments,
        allAbandonedCarts,
        allFaqs,
      ] = await Promise.all([
        db.select().from(shopSettings).limit(1),
        db.select().from(categories).orderBy(asc(categories.displayOrder), asc(categories.id)),
        getHydratedProducts(true),
        db.select().from(orders).orderBy(desc(orders.createdAt)),
        db.select().from(orderItems),
        db.select().from(reviews).orderBy(desc(reviews.createdAt)),
        db.select().from(communityPosts).orderBy(desc(communityPosts.createdAt)),
        db.select().from(customers).orderBy(desc(customers.totalSpent)),
        db.select().from(adminUsers).orderBy(asc(adminUsers.id)),
        db.select().from(payments).orderBy(desc(payments.createdAt)),
        db.select().from(abandonedCarts).orderBy(desc(abandonedCarts.updatedAt)).limit(100),
        db.select().from(conciergeFaqs).orderBy(asc(conciergeFaqs.sortOrder), asc(conciergeFaqs.id)),
      ]);
      const settingsRow = settingsRows[0];

      // Group the items by order once, instead of scanning every item for every order.
      const itemsByOrder = new Map<number, typeof allOrderItems>();
      for (const item of allOrderItems) {
        const bucket = itemsByOrder.get(item.orderId);
        if (bucket) bucket.push(item);
        else itemsByOrder.set(item.orderId, [item]);
      }
      const hydratedOrders = allOrders.map((o) => ({
        ...o,
        createdAt: o.createdAt.toISOString(),
        items: itemsByOrder.get(o.id) ?? [],
      }));

      res.json({
        currentAdmin: adminUser,
        settings: settingsRow,
        categories: allCats,
        products: allProducts,
        orders: hydratedOrders,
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
        faqs: allFaqs.map((f) => ({
          id: f.id,
          keywords: f.keywords,
          answerEn: f.answerEn,
          answerHi: f.answerHi,
          answerGu: f.answerGu,
          sortOrder: f.sortOrder,
          isActive: f.isActive,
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

      const categoryId = body.categoryId ? Number(body.categoryId) : null;
      const imagesInput = Array.isArray(body.images) ? body.images : [];
      const parsedVariants = parseVariantRows(body.variants);
      if (!parsedVariants.ok) {
        res.status(400).json({ error: parsedVariants.error });
        return;
      }
      const uniqueSlug = await uniqueProductSlug(name);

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
            longevity: String(body.longevity ?? '').trim().slice(0, 80),
            discountPercent: Math.max(0, Math.min(80, Number(body.discountPercent) || 0)),
            isFeatured: Boolean(body.isFeatured),
            isBestSeller: Boolean(body.isBestSeller),
            isNewArrival: Boolean(body.isNewArrival ?? true),
            isGiftSet: Boolean(body.isGiftSet),
            isActive: body.isActive !== false,
          })
          .returning();

        const cleanImages = imagesInput
          .map((img: unknown) => cleanProductImageUrl(img))
          .filter((url: string | null): url is string => Boolean(url))
          .slice(0, 6);

        if (cleanImages.length > 0) {
          await tx.insert(productImages).values(
            cleanImages.map((url: string, idx: number) => ({
              productId: prod.id,
              url,
              altText: name,
              sortOrder: idx,
            })),
          );
        }

        await syncProductVariants(tx, prod.id, parsedVariants.value);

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
      // Sizes are checked before anything is saved, so a bad price or stock never half-saves the product.
      let sizesToSave: VariantInput[] | null = null;
      if (body.variants !== undefined) {
        const parsedSizes = parseVariantRows(body.variants);
        if (!parsedSizes.ok) {
          res.status(400).json({ error: parsedSizes.error });
          return;
        }
        sizesToSave = parsedSizes.value;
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
            longevity: String(body.longevity ?? '').trim().slice(0, 80),
            discountPercent: Math.max(0, Math.min(80, Number(body.discountPercent) || 0)),
            isFeatured: Boolean(body.isFeatured),
            isBestSeller: Boolean(body.isBestSeller),
            isNewArrival: Boolean(body.isNewArrival),
            isGiftSet: Boolean(body.isGiftSet),
            isActive: body.isActive !== false,
            updatedAt: new Date(),
          })
          .where(eq(products.id, id));

        if (Array.isArray(body.images)) {
          const cleanImages = body.images
            .map((img: unknown) => cleanProductImageUrl(img))
            .filter((url: string | null): url is string => Boolean(url))
            .slice(0, 6);
          // An empty list removes the photos; a list of only unusable entries changes nothing.
          if (cleanImages.length > 0 || body.images.length === 0) {
            await tx.delete(productImages).where(eq(productImages.productId, id));
          }
          if (cleanImages.length > 0) {
            await tx.insert(productImages).values(
              cleanImages.map((url: string, idx: number) => ({
                productId: id,
                url,
                altText: name,
                sortOrder: idx,
              })),
            );
          }
        }

        if (sizesToSave) {
          // Sizes are updated in place, so past orders and the stock history keep pointing at the right size.
          await syncProductVariants(tx, id, sizesToSave);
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
          slug: await uniqueProductSlug(`${orig.name} Reserve`),
          description: orig.description,
          categoryId: orig.categoryId,
          fragranceFamily: orig.fragranceFamily,
          intensity: orig.intensity,
          topNotes: orig.topNotes,
          middleNotes: orig.middleNotes,
          baseNotes: orig.baseNotes,
          longevity: orig.longevity,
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
            sku: `AHP-${copy.id}-${skuPart(v.sizeLabel)}`,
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
      const skipped: Array<{ row: number; name: string; reason: string }> = [];
      for (const [index, row] of rows.slice(0, 100).entries()) {
        const name = String(row?.name ?? '').trim();
        const lineNumber = index + 2; // line 1 of the CSV is the header
        if (!name) {
          skipped.push({ row: lineNumber, name: '', reason: 'No product name.' });
          continue;
        }
        // A bad price or stock skips the row and says why. It is never replaced with a made-up default.
        const price6ml = parsePriceCell(row.price6ml);
        if (!price6ml.ok) {
          skipped.push({ row: lineNumber, name, reason: `6ml price: ${price6ml.error}` });
          continue;
        }
        const stock = parseStockCell(row.stock, 20);
        if (!stock.ok) {
          skipped.push({ row: lineNumber, name, reason: `Stock: ${stock.error}` });
          continue;
        }
        const catId = catByName.get(String(row.category ?? '').trim().toLowerCase()) ?? cats[0]?.id ?? null;
        const uniqueSlug = await uniqueProductSlug(name);
        const base = price6ml.value;
        await db.transaction(async (tx) => {
          const [prod] = await tx
            .insert(products)
            .values({
              name,
              slug: uniqueSlug,
              description: String(row.description || 'Pure artisanal Arabic attar perfume oil.'),
              categoryId: catId,
              fragranceFamily: String(row.fragranceFamily || 'Oud'),
              intensity: String(row.intensity || 'Balanced'),
              // Notes stay blank unless the CSV gives them. Invented notes would be published as product facts.
              topNotes: String(row.topNotes ?? '').trim(),
              middleNotes: String(row.middleNotes ?? '').trim(),
              baseNotes: String(row.baseNotes ?? '').trim(),
              isNewArrival: true,
              isActive: true,
            })
            .returning();
          await syncProductVariants(tx, prod.id, [
            { sizeLabel: '3ml', price: Math.round(base * 0.56), compareAtPrice: null, stockQuantity: stock.value, seenStockQuantity: null },
            { sizeLabel: '6ml', price: base, compareAtPrice: null, stockQuantity: stock.value, seenStockQuantity: null },
            { sizeLabel: '12ml', price: Math.round(base * 1.85), compareAtPrice: null, stockQuantity: stock.value, seenStockQuantity: null },
          ]);
        });
        importedCount += 1;
      }

      res.json({ importedCount, skipped });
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
        const [existing] = await tx.select().from(orders).where(eq(orders.id, id)).for('update');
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
        if (orderStatus) {
          // The shopkeeper has now decided this order's status; a late payment must not override it.
          await tx
            .update(payments)
            .set({ status: 'created' })
            .where(and(eq(payments.orderId, id), eq(payments.status, PAYMENT_EXPIRED)));
        }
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

  // Courier and tracking number, shown to the customer on the order tracker. Saved on their own, so
  // they never touch stock or payment. A field that is not sent is left as it is.
  app.patch('/api/admin/orders/:id/shipping', requireAuth, requireAdmin, async (req, res) => {
    try {
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        res.status(400).json({ error: 'Invalid order.' });
        return;
      }
      const updates: Record<string, unknown> = { updatedAt: new Date() };
      if (req.body?.courierName !== undefined) {
        updates.courierName = cleanShippingField(req.body.courierName, 60);
      }
      if (req.body?.trackingNumber !== undefined) {
        updates.trackingNumber = cleanShippingField(req.body.trackingNumber, 60);
      }
      const [updated] = await db
        .update(orders)
        .set(updates)
        .where(eq(orders.id, id))
        .returning({ id: orders.id });
      if (!updated) {
        res.status(404).json({ error: 'Order not found.' });
        return;
      }
      res.json({ updated: true });
    } catch (error) {
      console.error('Update shipping error:', error);
      res.status(500).json({ error: 'Unable to save shipping details.' });
    }
  });

  // The owner's private note. Only the dashboard reads it; the customer tracker never includes it.
  app.patch('/api/admin/orders/:id/internal-note', requireAuth, requireAdmin, async (req, res) => {
    try {
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        res.status(400).json({ error: 'Invalid order.' });
        return;
      }
      // A missing field must not clear the note, so only text is accepted (an empty string clears it on purpose).
      if (typeof req.body?.internalNote !== 'string') {
        res.status(400).json({ error: 'Write the note as text.' });
        return;
      }
      const note = normalizeInternalNote(req.body.internalNote);
      const [updated] = await db
        .update(orders)
        .set({ internalNote: note, updatedAt: new Date() })
        .where(eq(orders.id, id))
        .returning({ id: orders.id });
      if (!updated) {
        res.status(404).json({ error: 'Order not found.' });
        return;
      }
      res.json({ updated: true, internalNote: note });
    } catch (error) {
      console.error('Update internal note error:', error);
      res.status(500).json({ error: 'Unable to save the note.' });
    }
  });

  // Inventory Quick Stock Update
  app.patch('/api/admin/inventory/:variantId', requireAuth, requireAdmin, async (req, res) => {
    try {
      const variantId = Number(req.params.variantId);
      const hasSet = req.body?.stockQuantity !== undefined && req.body?.stockQuantity !== null;
      const hasAdjust = req.body?.adjustBy !== undefined && req.body?.adjustBy !== null;
      const setTo = toFiniteNumber(req.body?.stockQuantity);
      const adjustBy = toFiniteNumber(req.body?.adjustBy);
      if (!Number.isInteger(variantId) || variantId <= 0 || hasSet === hasAdjust) {
        res.status(400).json({ error: 'Send either a stock count or a stock change, not both.' });
        return;
      }
      if (hasSet && (!Number.isInteger(setTo) || setTo < 0 || setTo > MAX_STOCK_UNITS)) {
        res.status(400).json({ error: 'Stock must be a whole number, 0 or more.' });
        return;
      }
      if (hasAdjust && (!Number.isInteger(adjustBy) || adjustBy === 0 || Math.abs(adjustBy) > MAX_STOCK_UNITS)) {
        res.status(400).json({ error: 'A stock change must be a whole number other than 0.' });
        return;
      }

      const result = await db.transaction(async (tx) => {
        // Lock the row, so the change lands on the stock that is there now, not on an earlier reading.
        const [variant] = await tx
          .select()
          .from(productVariants)
          .where(eq(productVariants.id, variantId))
          .for('update');
        if (!variant) return null;
        const after = hasSet ? setTo : Math.max(0, variant.stockQuantity + adjustBy);
        const change = after - variant.stockQuantity;
        if (change !== 0) {
          await tx.update(productVariants).set({ stockQuantity: after }).where(eq(productVariants.id, variantId));
          await tx.insert(inventoryLogs).values({
            productId: variant.productId,
            variantId,
            changeAmount: change,
            reason: hasSet ? 'Shopkeeper stock adjustment' : 'Shopkeeper quick restock',
          });
        }
        return { stockQuantity: after };
      });
      if (!result) {
        res.status(404).json({ error: 'Variant not found.' });
        return;
      }
      res.json({ updated: true, stockQuantity: result.stockQuantity });
    } catch (error) {
      console.error('Inventory update error:', error);
      res.status(500).json({ error: 'Unable to update stock.' });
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

      const { shopName } = await loadSiteSnapshot();
      const [created] = await db
        .insert(communityPosts)
        .values({
          title,
          body,
          postType,
          authorName: `${shopName} Atelier`,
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
      for (const key of ['title', 'body'] as const) {
        if (typeof req.body?.[key] !== 'string') continue;
        const value = req.body[key].trim();
        if (!value) {
          res.status(400).json({ error: 'Title and message cannot be empty.' });
          return;
        }
        updates[key] = value;
      }
      if (['announcement', 'offer'].includes(String(req.body?.postType))) updates.postType = req.body.postType;
      if (Object.keys(updates).length === 0) {
        res.status(400).json({ error: 'Nothing to update.' });
        return;
      }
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

  // Offline Concierge FAQ CRUD
  app.post('/api/admin/faqs', requireAuth, requireAdmin, async (req, res) => {
    try {
      const keywords = String(req.body?.keywords ?? '').trim().slice(0, 300);
      const answerEn = String(req.body?.answerEn ?? '').trim().slice(0, 800);
      const answerHi = String(req.body?.answerHi ?? '').trim().slice(0, 800);
      const answerGu = String(req.body?.answerGu ?? '').trim().slice(0, 800);
      const sortOrder = Math.max(0, Math.round(Number(req.body?.sortOrder) || 0));
      const isActive = req.body?.isActive !== false;

      if (!keywords || !answerEn) {
        res.status(400).json({ error: 'Keywords and English answer are required.' });
        return;
      }

      const [created] = await db
        .insert(conciergeFaqs)
        .values({ keywords, answerEn, answerHi, answerGu, sortOrder, isActive })
        .returning();

      res.status(201).json({
        faq: {
          id: created.id,
          keywords: created.keywords,
          answerEn: created.answerEn,
          answerHi: created.answerHi,
          answerGu: created.answerGu,
          sortOrder: created.sortOrder,
          isActive: created.isActive,
        },
      });
    } catch (error) {
      console.error('Create FAQ error:', error);
      res.status(500).json({ error: 'Unable to save FAQ.' });
    }
  });

  app.put('/api/admin/faqs/:id', requireAuth, requireAdmin, async (req, res) => {
    try {
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        res.status(400).json({ error: 'Invalid FAQ ID.' });
        return;
      }
      const keywords = String(req.body?.keywords ?? '').trim().slice(0, 300);
      const answerEn = String(req.body?.answerEn ?? '').trim().slice(0, 800);
      const answerHi = String(req.body?.answerHi ?? '').trim().slice(0, 800);
      const answerGu = String(req.body?.answerGu ?? '').trim().slice(0, 800);
      const sortOrder = Math.max(0, Math.round(Number(req.body?.sortOrder) || 0));
      const isActive = req.body?.isActive !== false;

      if (!keywords || !answerEn) {
        res.status(400).json({ error: 'Keywords and English answer are required.' });
        return;
      }

      const [updated] = await db
        .update(conciergeFaqs)
        .set({ keywords, answerEn, answerHi, answerGu, sortOrder, isActive, updatedAt: new Date() })
        .where(eq(conciergeFaqs.id, id))
        .returning();

      if (!updated) {
        res.status(404).json({ error: 'FAQ not found.' });
        return;
      }

      res.json({
        faq: {
          id: updated.id,
          keywords: updated.keywords,
          answerEn: updated.answerEn,
          answerHi: updated.answerHi,
          answerGu: updated.answerGu,
          sortOrder: updated.sortOrder,
          isActive: updated.isActive,
        },
      });
    } catch (error) {
      console.error('Update FAQ error:', error);
      res.status(500).json({ error: 'Unable to update FAQ.' });
    }
  });

  app.delete('/api/admin/faqs/:id', requireAuth, requireAdmin, async (req, res) => {
    try {
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        res.status(400).json({ error: 'Invalid FAQ ID.' });
        return;
      }
      await db.delete(conciergeFaqs).where(eq(conciergeFaqs.id, id));
      res.json({ deleted: true });
    } catch (error) {
      console.error('Delete FAQ error:', error);
      res.status(500).json({ error: 'Unable to delete FAQ.' });
    }
  });

  // Back-in-stock requests (admin). "inStockNow" marks the ones to message: the size is back and the customer is waiting.
  app.get('/api/admin/stock-alerts', requireAuth, requireAdmin, async (_req, res) => {
    try {
      const rows = await db
        .select({
          id: stockAlerts.id,
          customerName: stockAlerts.customerName,
          customerPhone: stockAlerts.customerPhone,
          status: stockAlerts.status,
          createdAt: stockAlerts.createdAt,
          notifiedAt: stockAlerts.notifiedAt,
          productName: products.name,
          sizeLabel: productVariants.sizeLabel,
          stockQuantity: productVariants.stockQuantity,
        })
        .from(stockAlerts)
        .innerJoin(products, eq(products.id, stockAlerts.productId))
        .innerJoin(productVariants, eq(productVariants.id, stockAlerts.variantId))
        .where(ne(stockAlerts.status, 'dismissed'))
        .orderBy(desc(stockAlerts.createdAt))
        .limit(300);
      res.json({
        alerts: rows.map((row) => ({
          id: row.id,
          productName: row.productName,
          sizeLabel: row.sizeLabel,
          inStockNow: row.stockQuantity > 0,
          customerName: row.customerName,
          customerPhone: row.customerPhone,
          status: row.status,
          requestedAt: row.createdAt.toISOString(),
          notifiedAt: row.notifiedAt ? row.notifiedAt.toISOString() : null,
        })),
      });
    } catch (error) {
      console.error('List stock alerts error:', error);
      res.status(500).json({ error: 'Unable to load back-in-stock requests.' });
    }
  });

  app.patch('/api/admin/stock-alerts/:id', requireAuth, requireAdmin, async (req, res) => {
    try {
      const id = Number(req.params.id);
      const status = String(req.body?.status ?? '');
      if (!Number.isInteger(id) || id <= 0) {
        res.status(400).json({ error: 'Invalid request ID.' });
        return;
      }
      if (status !== 'waiting' && status !== 'notified' && status !== 'dismissed') {
        res.status(400).json({ error: 'Choose waiting, notified or dismissed.' });
        return;
      }
      const [updated] = await db
        .update(stockAlerts)
        .set({ status, notifiedAt: status === 'notified' ? new Date() : null })
        .where(eq(stockAlerts.id, id))
        .returning({ id: stockAlerts.id });
      if (!updated) {
        res.status(404).json({ error: 'Request not found.' });
        return;
      }
      await recordAdminActivity(req, 'stock-alert.update', `Back-in-stock request #${id} marked ${status}`);
      res.json({ updated: true });
    } catch (error) {
      console.error('Update stock alert error:', error);
      res.status(500).json({ error: 'Unable to update this request.' });
    }
  });

  // Wholesale, gifting and general enquiries (admin).
  app.get('/api/admin/enquiries', requireAuth, requireAdmin, async (_req, res) => {
    try {
      const rows = await db.select().from(enquiries).orderBy(desc(enquiries.createdAt)).limit(300);
      res.json({
        enquiries: rows.map((row) => ({
          id: row.id,
          kind: row.kind,
          name: row.name,
          phone: row.phone,
          city: row.city,
          message: row.message,
          status: row.status,
          createdAt: row.createdAt.toISOString(),
        })),
      });
    } catch (error) {
      console.error('List enquiries error:', error);
      res.status(500).json({ error: 'Unable to load enquiries.' });
    }
  });

  app.patch('/api/admin/enquiries/:id', requireAuth, requireAdmin, async (req, res) => {
    try {
      const id = Number(req.params.id);
      const status = String(req.body?.status ?? '');
      if (!Number.isInteger(id) || id <= 0) {
        res.status(400).json({ error: 'Invalid enquiry ID.' });
        return;
      }
      if (status !== 'new' && status !== 'contacted' && status !== 'closed') {
        res.status(400).json({ error: 'Choose new, contacted or closed.' });
        return;
      }
      const [updated] = await db
        .update(enquiries)
        .set({ status, updatedAt: new Date() })
        .where(eq(enquiries.id, id))
        .returning({ id: enquiries.id });
      if (!updated) {
        res.status(404).json({ error: 'Enquiry not found.' });
        return;
      }
      await recordAdminActivity(req, 'enquiry.update', `Enquiry #${id} marked ${status}`);
      res.json({ updated: true });
    } catch (error) {
      console.error('Update enquiry error:', error);
      res.status(500).json({ error: 'Unable to update this enquiry.' });
    }
  });

  // Discount codes (admin). Uses are counted from live orders, so cancelling an order frees its use.
  app.get('/api/admin/coupons', requireAuth, requireAdmin, async (_req, res) => {
    try {
      const rows = await db.select().from(coupons).orderBy(desc(coupons.createdAt));
      const usageRows = await db
        .select({
          code: orders.couponCode,
          uses: sql<number>`count(*)::int`,
          discountGiven: sql<number>`coalesce(sum(${orders.discountAmount}), 0)::int`,
        })
        .from(orders)
        .where(and(ne(orders.couponCode, ''), ne(orders.orderStatus, 'Cancelled')))
        .groupBy(orders.couponCode);
      const usageByCode = new Map(
        usageRows.map((usageRow) => [usageRow.code, { uses: usageRow.uses, discountGiven: usageRow.discountGiven }]),
      );
      res.json({ coupons: rows.map((row) => couponRowToJson(row, usageByCode.get(row.code))) });
    } catch (error) {
      console.error('List coupons error:', error);
      res.status(500).json({ error: 'Unable to load coupons.' });
    }
  });

  app.post('/api/admin/coupons', requireAuth, requireAdmin, async (req, res) => {
    try {
      const parsed = parseCouponInput(req.body);
      if (!parsed.ok) {
        res.status(400).json({ error: parsed.error });
        return;
      }
      const [created] = await db.insert(coupons).values(parsed.value).returning();
      await recordAdminActivity(req, 'coupon.create', `${created.code}: ${describeCoupon(couponRulesFromRow(created))}`);
      res.status(201).json({ coupon: couponRowToJson(created) });
    } catch (error) {
      if (isUniqueViolation(error)) {
        res.status(409).json({ error: 'A coupon with this code already exists.' });
        return;
      }
      console.error('Create coupon error:', error);
      res.status(500).json({ error: 'Unable to save this coupon.' });
    }
  });

  app.put('/api/admin/coupons/:id', requireAuth, requireAdmin, async (req, res) => {
    try {
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        res.status(400).json({ error: 'Invalid coupon ID.' });
        return;
      }
      const parsed = parseCouponInput(req.body);
      if (!parsed.ok) {
        res.status(400).json({ error: parsed.error });
        return;
      }
      const [updated] = await db.update(coupons).set(parsed.value).where(eq(coupons.id, id)).returning();
      if (!updated) {
        res.status(404).json({ error: 'Coupon not found.' });
        return;
      }
      await recordAdminActivity(
        req,
        'coupon.update',
        `${updated.code}: ${describeCoupon(couponRulesFromRow(updated))}${updated.isActive ? '' : ' (switched off)'}`,
      );
      res.json({ coupon: couponRowToJson(updated) });
    } catch (error) {
      if (isUniqueViolation(error)) {
        res.status(409).json({ error: 'A coupon with this code already exists.' });
        return;
      }
      console.error('Update coupon error:', error);
      res.status(500).json({ error: 'Unable to save this coupon.' });
    }
  });

  app.delete('/api/admin/coupons/:id', requireAuth, requireAdmin, async (req, res) => {
    try {
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        res.status(400).json({ error: 'Invalid coupon ID.' });
        return;
      }
      // Orders keep the code they used, so deleting a coupon never changes past orders.
      const [removed] = await db.delete(coupons).where(eq(coupons.id, id)).returning({ code: coupons.code });
      if (!removed) {
        res.status(404).json({ error: 'Coupon not found.' });
        return;
      }
      await recordAdminActivity(req, 'coupon.delete', removed.code);
      res.json({ deleted: true });
    } catch (error) {
      console.error('Delete coupon error:', error);
      res.status(500).json({ error: 'Unable to delete this coupon.' });
    }
  });

  // Staff activity log, newest first. Read-only; the server writes every entry.
  app.get('/api/admin/activity', requireAuth, requireAdmin, async (_req, res) => {
    try {
      const rows = await db
        .select()
        .from(adminActivity)
        .orderBy(desc(adminActivity.createdAt), desc(adminActivity.id))
        .limit(200);
      res.json({
        activity: rows.map((row) => ({
          id: row.id,
          actor: row.actor,
          action: row.action,
          summary: row.summary,
          createdAt: row.createdAt.toISOString(),
        })),
      });
    } catch (error) {
      console.error('Activity log error:', error);
      res.status(500).json({ error: 'Unable to load the activity log.' });
    }
  });

  // Shop Settings Update (Brand, Header, Hero, Footer, Social, Delivery & Payments)
  app.put('/api/admin/settings', requireAuth, requireAdmin, async (req, res) => {
    try {
      const body = req.body ?? {};
      const [existing] = await db.select().from(shopSettings).limit(1);
      if (!existing) {
        res.status(404).json({ error: 'Settings not initialized.' });
        return;
      }

      let siteContent = existing.siteContent;
      if (body.siteContent !== undefined) {
        const { content, rejected } = sanitizeSiteContent(body.siteContent);
        if (rejected.length > 0) {
          res.status(400).json({ error: `Not saved. Please check: ${rejected.join(', ')}.` });
          return;
        }
        // A photo sent back by its public address means "keep the one already saved".
        const previous = resolveSiteContent(existing.siteContent);
        for (const field of Object.values(SITE_MEDIA)) {
          if (content[field]?.startsWith('/api/site-media/')) content[field] = previous[field];
        }
        siteContent = content as Record<string, unknown>;
      }

      // A new UPI ID that is not in name@bank form would send customers' payments to the wrong place, so refuse it.
      // An unchanged ID is not re-checked, so saving other settings still works.
      const upiIdInput = String(body.upiId ?? '').trim();
      if (body.upiId !== undefined && upiIdInput !== existing.upiId.trim() && upiIdInput && !isValidUpiId(upiIdInput)) {
        res.status(400).json({ error: 'Not saved. The UPI ID should look like name@bank, for example shop@okicici.' });
        return;
      }

      const cleanText = (val: unknown, fallback: string, maxLen: number) =>
        val === undefined ? fallback : String(val ?? '').trim().slice(0, maxLen);

      const cleanSocialUrl = (val: unknown, fallback: string) => {
        if (val === undefined) return fallback;
        const s = String(val ?? '').trim().slice(0, 300);
        if (!s) return '';
        return isSafeHttpUrl(s) ? s : fallback;
      };

      const cleanQrImage = (val: unknown, fallback: string) => {
        if (val === undefined) return fallback;
        const s = String(val ?? '').trim();
        if (!s) return '';
        if (parseDataImageUri(s, 3 * 1024 * 1024)) return s;
        if (s.length <= 500 && /^\/assets\/[a-zA-Z0-9/_.-]+$/.test(s) && !s.includes('..')) return s;
        if (s.length <= 500 && isSafeHttpUrl(s)) return s;
        return fallback;
      };

      const [updated] = await db
        .update(shopSettings)
        .set({
          shopName: cleanText(body.shopName, existing.shopName, 80) || existing.shopName,
          tagline: cleanText(body.tagline, existing.tagline, 180),
          whatsappNumber: normalizeWhatsappDigits(body.whatsappNumber ?? existing.whatsappNumber),
          phoneDisplay: cleanText(body.phoneDisplay, existing.phoneDisplay, 40),
          supportEmail: cleanText(body.supportEmail, existing.supportEmail, 120),
          address: cleanText(body.address, existing.address, 300),
          businessHours: cleanText(body.businessHours, existing.businessHours, 120),
          storeState: cleanText(body.storeState, existing.storeState, 60) || 'Gujarat',
          sameStateDeliveryDays: cleanText(body.sameStateDeliveryDays, existing.sameStateDeliveryDays, 20) || '2–4',
          otherStateDeliveryDays: cleanText(body.otherStateDeliveryDays, existing.otherStateDeliveryDays, 20) || '4–7',
          freeDeliveryThreshold: Math.max(0, Number(body.freeDeliveryThreshold ?? existing.freeDeliveryThreshold) || 0),
          standardDeliveryCharge: Math.max(0, Number(body.standardDeliveryCharge ?? existing.standardDeliveryCharge) || 0),
          headerNavCollection: cleanText(body.headerNavCollection, existing.headerNavCollection, 30) || 'Collection',
          headerNavFinder: cleanText(body.headerNavFinder, existing.headerNavFinder, 30) || 'Fragrance Finder',
          headerNavGifts: cleanText(body.headerNavGifts, existing.headerNavGifts, 30) || 'Gift Sets',
          headerNavCommunity: cleanText(body.headerNavCommunity, existing.headerNavCommunity, 30) || 'Community',
          headerNavAdmin: cleanText(body.headerNavAdmin, existing.headerNavAdmin, 30) || 'Shopkeeper',
          headerBagLabel: cleanText(body.headerBagLabel, existing.headerBagLabel, 20) || 'Bag',
          heroEyebrow: cleanText(body.heroEyebrow, existing.heroEyebrow, 120),
          heroHeadline: cleanText(body.heroHeadline, existing.heroHeadline, 180) || existing.heroHeadline,
          heroSubheadline: cleanText(body.heroSubheadline, existing.heroSubheadline, 400),
          heroCtaText: cleanText(body.heroCtaText, existing.heroCtaText, 40) || 'Explore Collection',
          heroSecondaryCtaText: cleanText(body.heroSecondaryCtaText, existing.heroSecondaryCtaText, 40) || 'Fragrance Finder',
          heroHighlights: cleanText(body.heroHighlights, existing.heroHighlights, 240),
          promoBannerText: cleanText(body.promoBannerText, existing.promoBannerText, 200),
          footerDescription: cleanText(body.footerDescription, existing.footerDescription, 400),
          footerNewsletterTitle: cleanText(body.footerNewsletterTitle, existing.footerNewsletterTitle, 80) || 'Private Reserve Batch Alerts',
          footerNewsletterSubtitle: cleanText(body.footerNewsletterSubtitle, existing.footerNewsletterSubtitle, 200),
          footerBottomText: cleanText(body.footerBottomText, existing.footerBottomText, 160),
          footerCopyrightText: cleanText(body.footerCopyrightText, existing.footerCopyrightText, 160),
          instagramUrl: cleanSocialUrl(body.instagramUrl, existing.instagramUrl),
          facebookUrl: cleanSocialUrl(body.facebookUrl, existing.facebookUrl),
          youtubeUrl: cleanSocialUrl(body.youtubeUrl, existing.youtubeUrl),
          whyPoint1Title: cleanText(body.whyPoint1Title, existing.whyPoint1Title, 80),
          whyPoint1Body: cleanText(body.whyPoint1Body, existing.whyPoint1Body, 220),
          whyPoint2Title: cleanText(body.whyPoint2Title, existing.whyPoint2Title, 80),
          whyPoint2Body: cleanText(body.whyPoint2Body, existing.whyPoint2Body, 220),
          whyPoint3Title: cleanText(body.whyPoint3Title, existing.whyPoint3Title, 80),
          whyPoint3Body: cleanText(body.whyPoint3Body, existing.whyPoint3Body, 220),
          aboutTitle: cleanText(body.aboutTitle, existing.aboutTitle, 120),
          aboutBody: cleanText(body.aboutBody, existing.aboutBody, 2000),
          aboutLocation: cleanText(body.aboutLocation, existing.aboutLocation, 160),
          aboutImageUrl: cleanQrImage(body.aboutImageUrl, existing.aboutImageUrl),
          upiId: cleanText(body.upiId, existing.upiId, 120),
          upiQrImageUrl: cleanQrImage(body.upiQrImageUrl, existing.upiQrImageUrl),
          razorpayEnabled: typeof body.razorpayEnabled === 'boolean' ? body.razorpayEnabled : existing.razorpayEnabled,
          codEnabled: typeof body.codEnabled === 'boolean' ? body.codEnabled : existing.codEnabled,
          siteContent,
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

  // Admin accounts: the store has one admin, set by ADMIN_USERNAME and ADMIN_PASSWORD.
  app.post('/api/admin/users', requireAuth, requireAdmin, (_req, res) => {
    res.status(403).json({
      error: 'Additional admin accounts are disabled. The store has one admin, set by ADMIN_USERNAME and ADMIN_PASSWORD.',
    });
  });

  app.delete('/api/admin/users/:id', requireAuth, requireAdmin, (_req, res) => {
    res.status(403).json({
      error: 'Additional admin accounts are disabled. The store has one admin, set by ADMIN_USERNAME and ADMIN_PASSWORD.',
    });
  });

  // Vite Middleware (Dev) or Static Assets (Prod) with SEO meta injection for /, /product/:slug & policy routes
  const isProd = process.env.NODE_ENV === 'production';
  const seoRoutes = ['/', '/product/:slug', '/about', '/blog', '/blog/:slug', '/privacy', '/refund', '/shipping', '/terms'];
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.get(seoRoutes, async (req, res, next) => {
      try {
        const rawHtml = await fs.readFile(path.resolve(__dirname, 'index.html'), 'utf-8');
        const transformed = await vite.transformIndexHtml(req.originalUrl, rawHtml);
        const origin = `${req.protocol}://${req.get('host')}`;
        const { html, notFound } = await injectSeoMeta(transformed, req.originalUrl, origin);
        res.status(notFound ? 404 : 200).set({ 'Content-Type': 'text/html' }).end(html);
      } catch (err) {
        next(err);
      }
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    const indexHtmlPath = path.join(distPath, 'index.html');
    // Non-hashed uploaded assets get a short cache; Vite hashed bundles get 1-year immutable cache
    app.use(
      '/assets/aistudio',
      express.static(path.join(distPath, 'assets', 'aistudio'), {
        index: false,
        maxAge: '1h',
        fallthrough: true,
      }),
    );
    app.use(
      '/assets',
      express.static(path.join(distPath, 'assets'), {
        index: false,
        maxAge: '1y',
        immutable: true,
        fallthrough: true,
      }),
    );
    app.use(express.static(distPath, { index: false, maxAge: '1h' }));
    app.get(seoRoutes, async (req, res) => {
      try {
        const rawHtml = await fs.readFile(indexHtmlPath, 'utf-8');
        const origin = `${req.protocol}://${req.get('host')}`;
        const { html, notFound } = await injectSeoMeta(rawHtml, req.originalUrl, origin);
        res
          .status(notFound ? 404 : 200)
          .set({ 'Content-Type': 'text/html', 'Cache-Control': 'no-cache' })
          .end(html);
      } catch {
        res.sendFile(indexHtmlPath);
      }
    });
    app.get('*', (_req, res) => {
      res.setHeader('Cache-Control', 'no-cache');
      res.sendFile(indexHtmlPath);
    });
  }

  const readCliFlag = (flag: string): string | undefined => {
    const idx = process.argv.indexOf(flag);
    if (idx !== -1 && idx + 1 < process.argv.length) {
      return process.argv[idx + 1];
    }
    const prefix = `${flag}=`;
    const matched = process.argv.find((arg) => arg.startsWith(prefix));
    return matched ? matched.slice(prefix.length) : undefined;
  };

  const port = Number(readCliFlag('--port') || process.env.PORT) || 3000;
  const host = readCliFlag('--host') || '0.0.0.0';
  const httpServer = app.listen(port, host, () => {
    console.log(`Al-Hafiz Perfume server running on http://${host}:${port}`);
  });
  httpServer.on('error', (err) => {
    console.error('HTTP server error:', err);
    process.exit(1);
  });

  const shutdown = (signal: string) => {
    console.log(`Received ${signal}, shutting down gracefully...`);
    httpServer.close(() => {
      process.exit(0);
    });
    setTimeout(() => process.exit(0), 5000).unref();
  };
  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
