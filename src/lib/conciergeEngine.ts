import type { ConciergeFaqDTO, ProductDTO, ShopSettingsDTO } from '../types/store.ts';

export type ConciergeLang = 'en' | 'hi' | 'gu';

export interface QuickReplyChip {
  label: string;
  query: string;
  action?: 'chat' | 'pincode' | 'track';
}

export interface ConciergeResponse {
  text: string;
  productIds: number[];
  quickReplies: QuickReplyChip[];
  suggestedAction: 'track' | 'pincode' | 'none';
  suggestWhatsApp: boolean;
  intent: string;
}

export interface ConciergeContext {
  products: ProductDTO[];
  faqs: ConciergeFaqDTO[];
  settings: ShopSettingsDTO;
  lang: ConciergeLang;
  /** True only when the server has both Razorpay keys. Unknown counts as not configured. */
  razorpayConfigured?: boolean;
}

export function normalizeText(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/[₹,._\-!?/\\()\[\]{}"':;]+/g, ' ')
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function parseBudgetINR(raw: string): number | null {
  const cleaned = raw.toLowerCase().replace(/,/g, '').replace(/₹/g, ' ');
  const patterns = [
    /(?:under|below|upto|up to|max|maximum|less than|within|budget)\s*(?:rs\.?|inr)?\s*(\d{3,5})/,
    /(\d{3,5})\s*(?:rs\.?|inr|rupees?|tak|thi ochha|thi ocha|se kam|ke andar|k andar|andar|mein|ma|sudhi|ni andar)/,
  ];
  for (const rx of patterns) {
    const m = cleaned.match(rx);
    if (m?.[1]) {
      const val = Number(m[1]);
      if (val >= 100 && val <= 50000) return val;
    }
  }
  return null;
}

export function parseRequestedSizeMl(raw: string): string | null {
  const m = raw.toLowerCase().match(/\b(3|6|12|24)\s*ml\b/);
  return m ? `${m[1]}ml` : null;
}

function hasAny(norm: string, words: string[]): boolean {
  return words.some((w) => norm.includes(normalizeText(w)));
}

const DICT = {
  greeting: [
    'hi', 'hello', 'hey', 'assalamu', 'salam', 'salaam', 'namaste', 'namaskar', 'kem cho',
    'kaise ho', 'good morning', 'good evening', 'hlo', 'नमस्ते', 'सलाम', 'हेलो', 'નમસ્તે', 'સલામ', 'કેમ છો',
  ],
  tracking: [
    'track', 'order status', 'where is my order', 'tracking', 'mera order', 'order kahan',
    'order status', 'maro order', 'order kya chhe', 'dispatch', 'courier', 'ट्रैक', 'ऑर्डर', 'ઓર્ડર', 'ટ્રેક',
  ],
  delivery: [
    'delivery', 'deliver', 'shipping', 'ship', 'pincode', 'pin code', 'kab tak', 'kitne din',
    'ketla divas', 'pahochega', 'pahunch', 'delivery charge', 'free delivery', 'डिलीवरी', 'शिपिंग',
    'पिनकोड', 'ડિલિવરી', 'શિપિંગ', 'પિનકોડ',
  ],
  coupon: [
    'coupon', 'offer', 'discount', 'code', 'promo', 'sale', 'chhoot', 'sasta', 'वॉउचर', 'कूपन',
    'ऑफर', 'छूट', 'કૂપન', 'ઓફર', 'ડિસ્કાઉન્ટ',
  ],
  payment: [
    'cod', 'cash on delivery', 'upi', 'razorpay', 'payment', 'pay', 'card', 'gpay', 'phonepe',
    'paytm', 'netbanking', 'online pay', 'पेमेंट', 'कैश', 'પેમેન્ટ', 'કેશ',
  ],
  refund: [
    'refund', 'return', 'cancel', 'exchange', 'damaged', 'leak', 'broken', 'wapas', 'pachu',
    'रिफंड', 'रिटर्न', 'कैंसल', 'રિફંડ', 'રિટર્ન', 'કેન્સલ',
  ],
  contact: [
    'whatsapp', 'contact', 'phone', 'call', 'number', 'support', 'help', 'owner', 'bulk',
    'wholesale', 'corporate', 'shaadi bulk', 'lagan bulk', 'संपर्क', 'नंबर', 'મદદ', 'સંપર્ક', 'વોટ્સએપ',
  ],
  recommend: [
    'recommend', 'suggest', 'best', 'popular', 'bestseller', 'top', 'konsa', 'kaunsa', 'kayu',
    'accha', 'saru', 'sujhao', 'बढ़िया', 'अच्छा', 'बेस्ट', 'શ્રેષ્ઠ', 'સારું', 'સજેસ્ટ',
  ],
  price: [
    'price', 'cost', 'rate', 'budget', 'under', 'below', 'cheap', 'affordable', 'daam', 'kimat',
    'bhav', 'kitne ka', 'ketla nu', 'tak', 'thi ochha', 'कीमत', 'दाम', 'બજેટ', 'કિંમત', 'ભાવ',
  ],
  size: [
    'size', 'ml', '3ml', '6ml', '12ml', '24ml', 'sample', 'vial', 'tola', 'small bottle',
    'साइज', 'बोतल', 'સાયઝ', 'બોટલ',
  ],
  scents: {
    oud: ['oud', 'oudh', 'agarwood', 'cambodian', 'assam', 'hindi oud', 'bakhoor', 'ऊद', 'ઓઉદ', 'ઉદ'],
    musk: ['musk', 'misk', 'tahara', 'white musk', 'black musk', 'kasturi', 'मस्क', 'कस्तूरी', 'મસ્ક'],
    rose: ['rose', 'ward', 'taif', 'gulab', 'damask', 'गुलाब', 'ગુલાબ'],
    amber: ['amber', 'saffron', 'zafran', 'kesar', 'mukhallat', 'warm', 'spicy', 'अंबर', 'केसर', 'અંબર', 'કેસર'],
    sandalwood: ['sandal', 'sandalwood', 'chandan', 'mysore', 'khus', 'vetiver', 'woody', 'चंदन', 'खस', 'ચંદન', 'ખસ'],
    floral: ['floral', 'flower', 'jasmine', 'mogra', 'phool', 'sweet', 'फूल', 'मोगरा', 'ફ્લોરલ', 'મોગરો'],
    fresh: ['fresh', 'cool', 'mitti', 'rain', 'citrus', 'neroli', 'summer', 'thanda', 'ताजा', 'मिट्टी', 'ફ્રેશ', 'માટી'],
  },
  occasions: {
    gift: ['gift', 'coffret', 'box', 'present', 'tohfa', 'bhet', 'गिफ्ट', 'तोहफा', 'ગિફ્ટ', 'ભેટ'],
    wedding: ['wedding', 'nikah', 'shaadi', 'lagan', 'bride', 'groom', 'party', 'शादी', 'निकाह', 'લગ્ન', 'નિકાહ'],
    eid: ['eid', 'ramadan', 'festival', 'diwali', 'jummah', 'namaz', 'prayer', 'ईद', 'नमाज', 'ઈદ', 'નમાઝ'],
    daily: ['daily', 'office', 'everyday', 'mild', 'light', 'rozana', 'regular', 'रोजाना', 'ऑफिस', 'રોજિંદા', 'ઓફિસ'],
  },
};

const QUICK_REPLIES: Record<ConciergeLang, QuickReplyChip[]> = {
  en: [
    { label: 'Oud', query: 'Best oud attar' },
    { label: 'Musk', query: 'White musk attar' },
    { label: 'Rose', query: 'Rose attar' },
    { label: 'Under ₹1,000', query: 'Attars under 1000' },
    { label: 'Gift Set', query: 'Gift set coffret' },
    { label: 'Track Order', query: '', action: 'track' },
  ],
  hi: [
    { label: 'ऊद (Oud)', query: 'Best oud attar' },
    { label: 'मस्क (Musk)', query: 'White musk attar' },
    { label: 'गुलाब (Rose)', query: 'Rose attar' },
    { label: '₹1,000 से कम', query: 'Attars under 1000' },
    { label: 'गिफ्ट सेट', query: 'Gift set coffret' },
    { label: 'ऑर्डर ट्रैक करें', query: '', action: 'track' },
  ],
  gu: [
    { label: 'ઉદ (Oud)', query: 'Best oud attar' },
    { label: 'મસ્ક (Musk)', query: 'White musk attar' },
    { label: 'ગુલાબ (Rose)', query: 'Rose attar' },
    { label: '₹1,000 થી ઓછા', query: '1000 thi ochha' },
    { label: 'ગિફ્ટ સેટ', query: 'Gift set coffret' },
    { label: 'ઓર્ડર ટ્રેક કરો', query: '', action: 'track' },
  ],
};

function pickText(lang: ConciergeLang, en: string, hi: string, gu: string): string {
  if (lang === 'hi') return hi || en;
  if (lang === 'gu') return gu || en;
  return en;
}

export function getWelcomeMessage(shopName: string, lang: ConciergeLang): string {
  return pickText(
    lang,
    `Assalamu Alaikum! I am the ${shopName} Help Chat. Ask about oud, musk, rose, budgets, offers, delivery estimates, or order tracking.`,
    `अस्सलामु अलैकुम! मैं ${shopName} की मदद चैट हूँ। इत्र, बजट, ऑफर, डिलीवरी अनुमान या ऑर्डर ट्रैकिंग के बारे में पूछें।`,
    `અસ્સલામુ અલૈકુમ! હું ${shopName} ની મદદ ચેટ છું. અત્તર, બજેટ, ઑફર, ડિલિવરી અંદાજ અથવા ઓર્ડર ટ્રેકિંગ વિશે પૂછો.`,
  );
}

export function getQuickReplies(lang: ConciergeLang): QuickReplyChip[] {
  return QUICK_REPLIES[lang];
}

export function respondOfflineConcierge(rawMessage: string, ctx: ConciergeContext): ConciergeResponse {
  const { products, faqs, settings, lang, razorpayConfigured = false } = ctx;
  const shopName = settings.shopName || 'Al-Hafiz Perfume';
  const norm = normalizeText(rawMessage);
  const budget = parseBudgetINR(rawMessage);
  const requestedSize = parseRequestedSizeMl(rawMessage);

  // 1. Admin-editable FAQ table check (matches keywords in EN/HI/Hinglish/GU)
  if (faqs.length > 0 && norm.length > 0) {
    let bestFaq: { faq: ConciergeFaqDTO; score: number } | null = null;
    for (const faq of faqs) {
      if (!faq.isActive) continue;
      const keywords = faq.keywords
        .split(',')
        .map((k) => normalizeText(k))
        .filter((k) => k.length >= 2);
      let score = 0;
      for (const kw of keywords) {
        if (norm.includes(kw)) score += kw.includes(' ') ? 3 : 2;
      }
      if (score > 0 && (!bestFaq || score > bestFaq.score)) {
        bestFaq = { faq, score };
      }
    }
    if (bestFaq) {
      const answer = pickText(
        lang,
        bestFaq.faq.answerEn,
        bestFaq.faq.answerHi,
        bestFaq.faq.answerGu,
      );
      return {
        text: answer,
        productIds: [],
        quickReplies: QUICK_REPLIES[lang],
        suggestedAction: 'none',
        suggestWhatsApp: false,
        intent: 'faq',
      };
    }
  }

  // 2. Greeting
  if (hasAny(norm, DICT.greeting) && norm.split(' ').length <= 4) {
    return {
      text: getWelcomeMessage(shopName, lang),
      productIds: [],
      quickReplies: QUICK_REPLIES[lang],
      suggestedAction: 'none',
      suggestWhatsApp: false,
      intent: 'greeting',
    };
  }

  // 3. Order Tracking
  if (hasAny(norm, DICT.tracking)) {
    return {
      text: pickText(
        lang,
        'Enter your Order Code (e.g. AHP-...) and registered mobile number below to check your live order status.',
        'अपने ऑर्डर की स्थिति देखने के लिए नीचे अपना ऑर्डर कोड और रजिस्टर्ड मोबाइल नंबर दर्ज करें।',
        'તમારા ઓર્ડરની સ્થિતિ જોવા માટે નીચે ઓર્ડર કોડ અને રજિસ્ટર્ડ મોબાઇલ નંબર દાખલ કરો.',
      ),
      productIds: [],
      quickReplies: QUICK_REPLIES[lang],
      suggestedAction: 'track',
      suggestWhatsApp: false,
      intent: 'tracking',
    };
  }

  // 4. Delivery / Pincode
  if (hasAny(norm, DICT.delivery) || /\b[1-9]\d{5}\b/.test(rawMessage)) {
    const sameDays = settings.sameStateDeliveryDays || '2–4';
    const otherDays = settings.otherStateDeliveryDays || '4–7';
    const freeLineEn =
      settings.freeDeliveryThreshold > 0
        ? ` Free delivery on orders above ₹${settings.freeDeliveryThreshold}.`
        : '';
    return {
      text: pickText(
        lang,
        `Estimated delivery across India: ${sameDays} business days within ${settings.storeState || 'our home state'}, and ${otherDays} business days for the rest of India (standard charge ₹${settings.standardDeliveryCharge}).${freeLineEn} These are estimates, not guarantees. Enter your 6-digit pincode below.`,
        `अनुमानित डिलीवरी समय: ${settings.storeState || 'हमारे राज्य'} में ${sameDays} कार्य दिवस और शेष भारत में ${otherDays} कार्य दिवस (शुल्क ₹${settings.standardDeliveryCharge})। यह एक अनुमान है, गारंटी नहीं। नीचे अपना 6-अंकों का पिनकोड डालें।`,
        `અંદાજિત ડિલિવરી સમય: ${settings.storeState || 'અમારા રાજ્ય'} માં ${sameDays} કામકાજના દિવસો અને ભારતના અન્ય રાજ્યોમાં ${otherDays} કામકાજના દિવસો (ચાર્જ ₹${settings.standardDeliveryCharge}). આ અંદાજ છે, ગેરંટી નથી. નીચે 6-અંકનો પિનકોડ નાખો.`,
      ),
      productIds: [],
      quickReplies: QUICK_REPLIES[lang],
      suggestedAction: 'pincode',
      suggestWhatsApp: false,
      intent: 'delivery',
    };
  }

  // 5. Offers / Discounts. Codes are checked in the bag at checkout; the saving is shown before payment.
  if (hasAny(norm, DICT.coupon)) {
    return {
      text: pickText(
        lang,
        'If you have a discount code, enter it in your bag at checkout and tap Apply. The saving is shown before you pay. For gift sets or bulk orders, message us on WhatsApp.',
        'अगर आपके पास डिस्काउंट कोड है, तो चेकआउट पर अपने बैग में उसे डालें और Apply दबाएँ। पेमेंट से पहले बचत दिखाई जाएगी। गिफ्ट सेट या थोक ऑर्डर के लिए हमें व्हाट्सएप पर मैसेज करें।',
        'જો તમારી પાસે ડિસ્કાઉન્ટ કોડ હોય, તો ચેકઆઉટ વખતે તમારી બેગમાં તે નાખો અને Apply દબાવો. ચુકવણી પહેલાં બચત બતાવવામાં આવશે. ગિફ્ટ સેટ અથવા જથ્થાબંધ ઓર્ડર માટે અમને વોટ્સએપ પર મેસેજ કરો.',
      ),
      productIds: [],
      quickReplies: QUICK_REPLIES[lang],
      suggestedAction: 'none',
      suggestWhatsApp: Boolean(settings.whatsappNumber.replace(/\D/g, '')),
      intent: 'offer',
    };
  }

  // 6. Payment / COD
  if (hasAny(norm, DICT.payment)) {
    const methods: string[] = [];
    // Listed only when the checkout offers it: enabled in settings AND the server has the keys.
    if (settings.razorpayEnabled && razorpayConfigured) methods.push('Razorpay (UPI, Cards, Netbanking)');
    // UPI works with a UPI ID or a custom QR code, the same rule the checkout uses.
    if (settings.upiId.trim() || settings.upiQrImageUrl?.trim()) methods.push('UPI Direct');
    if (settings.codEnabled) methods.push('Cash on Delivery (COD)');
    if (methods.length === 0) {
      return {
        text: pickText(
          lang,
          'Online ordering is not open yet, so payment options are not available right now. Please check back soon.',
          'ऑनलाइन ऑर्डर अभी शुरू नहीं हुआ है, इसलिए अभी भुगतान विकल्प उपलब्ध नहीं हैं। कृपया बाद में फिर देखें।',
          'ઓનલાઇન ઓર્ડર હજી શરૂ થયા નથી, તેથી અત્યારે પેમેન્ટ વિકલ્પો ઉપલબ્ધ નથી. કૃપા કરીને થોડી વાર પછી ફરી તપાસો.',
        ),
        productIds: [],
        quickReplies: QUICK_REPLIES[lang],
        suggestedAction: 'none',
        suggestWhatsApp: false,
        intent: 'payment',
      };
    }
    const summary = methods.join(', ');
    return {
      text: pickText(
        lang,
        `Available payment options: ${summary}.${settings.codEnabled ? '' : ' Cash on Delivery is currently disabled.'} Guest checkout takes under a minute—no account required.`,
        `उपलब्ध भुगतान विकल्प: ${summary}।${settings.codEnabled ? '' : ' कैश ऑन डिलीवरी अभी बंद है।'} बिना अकाउंट बनाए 1 मिनट में गेस्ट चेकआउट करें।`,
        `ઉપલબ્ધ પેમેન્ટ વિકલ્પો: ${summary}.${settings.codEnabled ? '' : ' કેશ ઓન ડિલિવરી હાલમાં બંધ છે.'} એકાઉન્ટ વગર 1 મિનિટમાં ગેસ્ટ ચેકઆઉટ કરો.`,
      ),
      productIds: [],
      quickReplies: QUICK_REPLIES[lang],
      suggestedAction: 'none',
      suggestWhatsApp: false,
      intent: 'payment',
    };
  }

  // 7. Refund / Return
  if (hasAny(norm, DICT.refund)) {
    return {
      text: pickText(
        lang,
        'Opened perfume oils cannot be returned for hygiene reasons. However, if a parcel arrives damaged, leaking, or wrong, send an unboxing photo/video within 48 hours for a free replacement or refund. Orders can be cancelled before dispatch.',
        'खुली हुई इत्र की बोतलें वापस नहीं होतीं। लेकिन यदि पार्सल टूटा, लीक या गलत मिलता है तो 48 घंटे के भीतर फोटो/वीडियो भेजें—हम फ्री रिप्लेसमेंट या रिफंड देंगे। डिस्पैच से पहले ऑर्डर कैंसल किया जा सकता है।',
        'ખોલેલી અત્તરની બોટલ પરત લેવાતી નથી. પરંતુ જો પાર્સલ તૂટેલું, લીક અથવા ખોટું મળે તો 48 કલાકમાં ફોટો/વીડિયો મોકલો—અમે ફ્રી રિપ્લેસમેન્ટ અથવા રિફંડ આપીશું. ડિસ્પેચ પહેલાં ઓર્ડર કેન્સલ કરી શકાય છે.',
      ),
      productIds: [],
      quickReplies: QUICK_REPLIES[lang],
      suggestedAction: 'none',
      suggestWhatsApp: true,
      intent: 'refund',
    };
  }

  // 8. Contact / Bulk / WhatsApp
  if (hasAny(norm, DICT.contact)) {
    return {
      text: pickText(
        lang,
        `Tap below to chat directly with our ${shopName} team on WhatsApp for personal advice, bulk wedding favours, or order support.`,
        `व्यक्तिगत सलाह, शादी/बल्क ऑर्डर या सहायता के लिए नीचे टैप करके सीधे व्हाट्सएप पर हमारी टीम से बात करें।`,
        `વ્યક્તિગત સલાહ, લગ્ન/બલ્ક ઓર્ડર અથવા મદદ માટે નીચે ટેપ કરીને સીધા વોટ્સએપ પર અમારી ટીમ સાથે વાત કરો.`,
      ),
      productIds: [],
      quickReplies: QUICK_REPLIES[lang],
      suggestedAction: 'none',
      suggestWhatsApp: true,
      intent: 'contact',
    };
  }

  // 9. Product scoring (active & in-stock items only)
  const inStockProducts = products.filter(
    (p) => p.isActive && p.variants.some((v) => v.stockQuantity > 0),
  );

  const matchedFamilies = (Object.entries(DICT.scents) as Array<[string, string[]]>)
    .filter(([, words]) => hasAny(norm, words))
    .map(([fam]) => fam);

  const matchedOccasions = (Object.entries(DICT.occasions) as Array<[string, string[]]>)
    .filter(([, words]) => hasAny(norm, words))
    .map(([occ]) => occ);

  const isProductIntent =
    matchedFamilies.length > 0 ||
    matchedOccasions.length > 0 ||
    budget !== null ||
    requestedSize !== null ||
    hasAny(norm, DICT.recommend) ||
    hasAny(norm, DICT.price) ||
    hasAny(norm, DICT.size);

  if (isProductIntent || norm.length >= 3) {
    const stopWords = new Set([
      'the', 'and', 'for', 'with', 'about', 'from', 'that', 'this', 'have', 'you', 'your',
      'can', 'show', 'tell', 'what', 'which', 'best', 'good', 'nice', 'want', 'need', 'give',
      'please', 'under', 'below', 'above', 'over', 'less', 'more', 'than', 'price', 'cost',
      'buy', 'shop', 'store', 'perfume', 'attar', 'ittar', 'scent', 'fragrance', 'oil',
      'tak', 'thi', 'ochha', 'chahiye', 'dikhao', 'batao', 'joke',
    ]);
    const tokens = norm.split(' ').filter((t) => t.length >= 3 && !stopWords.has(t) && !/^\d+$/.test(t));
    const hasBroadRecommend =
      isProductIntent &&
      matchedFamilies.length === 0 &&
      matchedOccasions.length === 0 &&
      (budget !== null || requestedSize !== null || hasAny(norm, DICT.recommend));

    const scored = inStockProducts
      .map((p) => {
        const availableVars = p.variants.filter((v) => v.stockQuantity > 0);
        const minPrice = Math.min(...availableVars.map((v) => v.price));
        if (budget !== null && minPrice > budget) {
          return { product: p, score: -1 };
        }
        if (requestedSize && !availableVars.some((v) => v.sizeLabel.toLowerCase().includes(requestedSize))) {
          return { product: p, score: -1 };
        }

        const normName = normalizeText(p.name);
        const normFamily = normalizeText(p.fragranceFamily);
        const haystack = normalizeText(
          `${p.name} ${p.categoryName} ${p.fragranceFamily} ${p.intensity} ${p.topNotes} ${p.middleNotes} ${p.baseNotes} ${p.description}`,
        );
        let score = 0;
        let hasSignal = false;

        if (matchedFamilies.length > 0) {
          let matchedAnyFamily = false;
          for (const fam of matchedFamilies) {
            if (haystack.includes(fam) || normFamily.includes(fam)) {
              matchedAnyFamily = true;
              hasSignal = true;
              if (haystack.includes(fam)) score += 6;
              if (normFamily.includes(fam)) score += 4;
            }
          }
          if (!matchedAnyFamily) {
            return { product: p, score: -1 };
          }
        }

        for (const occ of matchedOccasions) {
          if (occ === 'gift' && p.isGiftSet) { score += 8; hasSignal = true; }
          if (occ === 'wedding' && (p.intensity === 'Intense' || p.isGiftSet || /oud|amber|rose|black musk/.test(haystack))) { score += 4; hasSignal = true; }
          if (occ === 'eid' && (p.isBestSeller || p.isFeatured || /oud|musk|rose/.test(haystack))) { score += 4; hasSignal = true; }
          if (occ === 'daily' && (p.intensity === 'Mild' || /white musk|fresh|sandal|khus/.test(haystack))) { score += 5; hasSignal = true; }
        }
        for (const tok of tokens) {
          if (normName.includes(tok)) { score += 5; hasSignal = true; }
          else if (haystack.includes(tok)) { score += 2; hasSignal = true; }
        }

        if (!hasSignal && !hasBroadRecommend) {
          return { product: p, score: 0 };
        }

        if (budget !== null) score += 2;
        if (requestedSize) score += 2;
        if (hasAny(norm, DICT.recommend) && p.isBestSeller) score += 3;
        if (p.isFeatured) score += 1;

        return { product: p, score };
      })
      .filter((entry) => entry.score > 0)
      .sort((a, b) => b.score - a.score);

    if (scored.length > 0) {
      const top = scored.slice(0, 3).map((s) => s.product);
      const introEn = budget
        ? `Here are in-stock attars matching your request under ₹${budget.toLocaleString('en-IN')}:`
        : requestedSize
        ? `Here are in-stock attars available in ${requestedSize}:`
        : `Here are the closest in-stock matches from ${shopName}:`;
      const introHi = budget
        ? `₹${budget.toLocaleString('en-IN')} के अंदर उपलब्ध हमारे इत्र:`
        : `आपकी पसंद के अनुसार हमारे स्टॉक में उपलब्ध इत्र:`;
      const introGu = budget
        ? `₹${budget.toLocaleString('en-IN')} થી ઓછી કિંમતે ઉપલબ્ધ અત્તર:`
        : `તમારી પસંદ મુજબ સ્ટોકમાં ઉપલબ્ધ અત્તર:`;

      return {
        text: pickText(lang, introEn, introHi, introGu),
        productIds: top.map((p) => p.id),
        quickReplies: QUICK_REPLIES[lang],
        suggestedAction: 'none',
        suggestWhatsApp: false,
        intent: 'product_match',
      };
    }

    if (budget !== null || isProductIntent) {
      return {
        text: pickText(
          lang,
          'I could not find a strong in-stock match for that exact filter. Try one of the quick options below or ask our team on WhatsApp.',
          'इस फ़िल्टर से मिलता-जुलता स्टॉक में इत्र नहीं मिला। नीचे दिए विकल्प आज़माएं या व्हाट्सएप पर पूछें।',
          'આ પસંદગી મુજબ સ્ટોકમાં અત્તર મળ્યું નથી. નીચેના વિકલ્પો અજમાવો અથવા વોટ્સએપ પર પૂછો.',
        ),
        productIds: [],
        quickReplies: QUICK_REPLIES[lang],
        suggestedAction: 'none',
        suggestWhatsApp: true,
        intent: 'weak_match',
      };
    }
  }

  // 10. Unknown fallback -> WhatsApp handoff with message pre-filled
  return {
    text: pickText(
      lang,
      `I am not completely sure about that. Tap a quick option below or message our team directly on WhatsApp with your question.`,
      `मैं इसका सटीक उत्तर नहीं दे पाया। नीचे के विकल्प चुनें या सीधे व्हाट्सएप पर हमारी टीम से पूछें।`,
      `મને આનો ચોક્કસ જવાબ ખબર નથી. નીચેના વિકલ્પો પસંદ કરો અથવા વોટ્સએપ પર અમારી ટીમને પૂછો.`,
    ),
    productIds: [],
    quickReplies: QUICK_REPLIES[lang],
    suggestedAction: 'none',
    suggestWhatsApp: true,
    intent: 'fallback',
  };
}
