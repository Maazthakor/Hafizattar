import assert from 'node:assert/strict';
import test from 'node:test';
import {
  normalizeText,
  parseBudgetINR,
  respondOfflineConcierge,
} from '../src/lib/conciergeEngine.ts';
import type { ConciergeFaqDTO, CouponDTO, ProductDTO, ShopSettingsDTO } from '../src/types/store.ts';

const baseSettings: ShopSettingsDTO = {
  id: 1,
  shopName: 'Al-Hafiz Perfume',
  tagline: 'Pure Attars',
  whatsappNumber: '919999999999',
  supportEmail: 'help@example.com',
  address: 'Surat, Gujarat',
  storeState: 'Gujarat',
  sameStateDeliveryDays: '2–4',
  otherStateDeliveryDays: '4–7',
  freeDeliveryThreshold: 1500,
  standardDeliveryCharge: 80,
  heroHeadline: '',
  heroSubheadline: '',
  promoBannerText: '',
  upiId: '',
  razorpayEnabled: true,
  codEnabled: false,
  newsletterSubscribersCount: 0,
};

const sampleProducts: ProductDTO[] = [
  {
    id: 1,
    name: 'Royal Cambodian Oud',
    slug: 'royal-cambodian-oud',
    description: 'Deep smoky aged agarwood attar.',
    categoryId: 1,
    categoryName: 'Oud',
    fragranceFamily: 'Oud',
    intensity: 'Intense',
    topNotes: 'Saffron',
    middleNotes: 'Rose',
    baseNotes: 'Aged Oud, Sandalwood',
    discountPercent: 0,
    isFeatured: true,
    isBestSeller: true,
    isNewArrival: false,
    isGiftSet: false,
    isActive: true,
    images: [],
    variants: [
      { id: 10, productId: 1, sizeLabel: '3ml', price: 850, compareAtPrice: null, stockQuantity: 10, sku: 'OUD-3' },
      { id: 11, productId: 1, sizeLabel: '6ml', price: 1600, compareAtPrice: null, stockQuantity: 5, sku: 'OUD-6' },
    ],
    reviews: [],
  },
  {
    id: 2,
    name: 'Pure White Musk Tahara',
    slug: 'pure-white-musk-tahara',
    description: 'Soft clean daily wear white musk oil.',
    categoryId: 2,
    categoryName: 'Musk',
    fragranceFamily: 'Musk',
    intensity: 'Mild',
    topNotes: 'White Blossom',
    middleNotes: 'Silk Musk',
    baseNotes: 'Clean Amber',
    discountPercent: 0,
    isFeatured: false,
    isBestSeller: true,
    isNewArrival: false,
    isGiftSet: false,
    isActive: true,
    images: [],
    variants: [
      { id: 20, productId: 2, sizeLabel: '6ml', price: 650, compareAtPrice: null, stockQuantity: 8, sku: 'MUSK-6' },
    ],
    reviews: [],
  },
  {
    id: 3,
    name: 'Sold Out Rose',
    slug: 'sold-out-rose',
    description: 'Damask rose oil.',
    categoryId: 3,
    categoryName: 'Rose',
    fragranceFamily: 'Floral',
    intensity: 'Balanced',
    topNotes: 'Taif Rose',
    middleNotes: 'Rose',
    baseNotes: 'Musk',
    discountPercent: 0,
    isFeatured: false,
    isBestSeller: false,
    isNewArrival: false,
    isGiftSet: false,
    isActive: true,
    images: [],
    variants: [
      { id: 30, productId: 3, sizeLabel: '6ml', price: 700, compareAtPrice: null, stockQuantity: 0, sku: 'ROSE-6' },
    ],
    reviews: [],
  },
];

const sampleCoupons: CouponDTO[] = [
  {
    id: 1,
    code: 'WELCOME10',
    description: '10% off first order',
    discountType: 'percent',
    discountValue: 10,
    minOrderAmount: 500,
    maxDiscount: 200,
    isActive: true,
  },
];

const sampleFaqs: ConciergeFaqDTO[] = [
  {
    id: 1,
    keywords: 'longevity, kitne ghante, ketla kalak',
    answerEn: 'Pure attars typically last 8-12 hours.',
    answerHi: 'शुद्ध इत्र 8-12 घंटे तक टिकते हैं।',
    answerGu: 'શુદ્ધ અત્તર સામાન્ય રીતે 8-12 કલાક ટકે છે.',
    sortOrder: 0,
    isActive: true,
  },
];

test('normalizeText and parseBudgetINR parse English, Hinglish and Gujarati budgets', () => {
  assert.equal(normalizeText('  Hello, ₹1,500!! '), 'hello 1 500');
  assert.equal(parseBudgetINR('oud under 1500'), 1500);
  assert.equal(parseBudgetINR('₹2000 tak best attar'), 2000);
  assert.equal(parseBudgetINR('1500 thi ochha attar'), 1500);
});

test('offline concierge matches products, excludes out-of-stock, and respects budget', () => {
  const ctx = {
    products: sampleProducts,
    coupons: sampleCoupons,
    faqs: sampleFaqs,
    settings: baseSettings,
    lang: 'en' as const,
  };
  const oudRes = respondOfflineConcierge('Best oud under 1000', ctx);
  assert.deepEqual(oudRes.productIds, [1]);
  assert.equal(oudRes.intent, 'product_match');

  const roseRes = respondOfflineConcierge('taif rose attar', ctx);
  assert.equal(roseRes.productIds.includes(3), false);
});

test('offline concierge handles FAQ, coupons, delivery, tracking in EN/HI/GU, and fallback', () => {
  const faqHi = respondOfflineConcierge('attar kitne ghante tikta hai', {
    products: sampleProducts,
    coupons: sampleCoupons,
    faqs: sampleFaqs,
    settings: baseSettings,
    lang: 'hi',
  });
  assert.equal(faqHi.intent, 'faq');
  assert.match(faqHi.text, /8-12/);

  const faqGu = respondOfflineConcierge('ketla kalak last kare', {
    products: sampleProducts,
    coupons: sampleCoupons,
    faqs: sampleFaqs,
    settings: baseSettings,
    lang: 'gu',
  });
  assert.equal(faqGu.intent, 'faq');
  assert.match(faqGu.text, /8-12/);

  const couponRes = respondOfflineConcierge('any offer or coupon code?', {
    products: sampleProducts,
    coupons: sampleCoupons,
    faqs: sampleFaqs,
    settings: baseSettings,
    lang: 'en',
  });
  assert.equal(couponRes.intent, 'coupon');
  assert.match(couponRes.text, /WELCOME10/);

  const trackRes = respondOfflineConcierge('મારો ઓર્ડર ટ્રેક કરો', {
    products: sampleProducts,
    coupons: sampleCoupons,
    faqs: sampleFaqs,
    settings: baseSettings,
    lang: 'gu',
  });
  assert.equal(trackRes.suggestedAction, 'track');

  const deliveryRes = respondOfflineConcierge('delivery time for 395003?', {
    products: sampleProducts,
    coupons: sampleCoupons,
    faqs: sampleFaqs,
    settings: baseSettings,
    lang: 'en',
  });
  assert.equal(deliveryRes.suggestedAction, 'pincode');
  assert.match(deliveryRes.text, /estimates, not guarantees/i);

  const fallbackRes = respondOfflineConcierge('tell me a joke about penguins', {
    products: sampleProducts,
    coupons: sampleCoupons,
    faqs: sampleFaqs,
    settings: baseSettings,
    lang: 'en',
  });
  assert.equal(fallbackRes.intent, 'fallback');
  assert.equal(fallbackRes.suggestWhatsApp, true);
});
