import assert from 'node:assert/strict';
import test from 'node:test';
import { respondOfflineConcierge, type ConciergeContext } from '../src/lib/conciergeEngine.ts';
import type { ShopSettingsDTO } from '../src/types/store.ts';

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
  upiQrImageUrl: '',
  razorpayEnabled: true,
  codEnabled: false,
  newsletterSubscribersCount: 0,
};

/** Asks the help chat about payment options, with the given settings and server key state. */
function askPayment(overrides: Partial<ShopSettingsDTO>, razorpayConfigured: boolean): string {
  const ctx: ConciergeContext = {
    products: [],
    faqs: [],
    settings: { ...baseSettings, ...overrides },
    lang: 'en',
    razorpayConfigured,
  };
  return respondOfflineConcierge('payment options', ctx).text;
}

test('help chat does not offer Razorpay when the server has no keys', () => {
  const text = askPayment({ razorpayEnabled: true, codEnabled: true }, false);
  assert.ok(!text.includes('Razorpay'), text);
  assert.ok(text.includes('Cash on Delivery'), text);
});

test('help chat offers Razorpay when it is enabled and the server has the keys', () => {
  const text = askPayment({ razorpayEnabled: true }, true);
  assert.ok(text.includes('Razorpay'), text);
});

test('help chat says ordering is not open when no payment method can be used', () => {
  const text = askPayment({ razorpayEnabled: true, codEnabled: false, upiId: '', upiQrImageUrl: '' }, false);
  assert.ok(text.includes('Online ordering is not open yet'), text);
});

test('help chat counts a custom UPI QR code as UPI, the same as the checkout does', () => {
  const text = askPayment(
    { razorpayEnabled: false, codEnabled: false, upiId: '', upiQrImageUrl: 'https://example.com/qr.png' },
    false,
  );
  assert.ok(text.includes('UPI Direct'), text);
});

test('help chat lists UPI, not Razorpay, when only a UPI ID is set', () => {
  const text = askPayment({ razorpayEnabled: true, codEnabled: false, upiId: 'shop@examplebank' }, false);
  assert.ok(text.includes('UPI Direct'), text);
  assert.ok(!text.includes('Razorpay'), text);
});
