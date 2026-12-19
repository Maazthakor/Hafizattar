import { count } from 'drizzle-orm';
import { db } from './index.ts';
import {
  categories,
  communityPosts,
  coupons,
  customers,
  orderItems,
  orders,
  payments,
  productImages,
  productVariants,
  products,
  reviews,
  shopSettings,
} from './schema.ts';

let seedPromise: Promise<void> | null = null;

export async function ensureSeeded(): Promise<void> {
  if (!seedPromise) {
    seedPromise = runSeedIfEmpty().catch((err) => {
      seedPromise = null;
      throw err;
    });
  }
  return seedPromise;
}

async function runSeedIfEmpty(): Promise<void> {
  const existingSettings = await db.select({ value: count() }).from(shopSettings);
  if (Number(existingSettings[0]?.value ?? 0) === 0) {
    await db.insert(shopSettings).values({
      shopName: 'Al-Hafiz Perfume',
      tagline: 'Pure Artisanal Arabic Attars & Aged Oud Oils',
      whatsappNumber: '919825012345',
      supportEmail: 'concierge@alhafizperfume.in',
      address: 'Zaveri Bazaar Heritage Lane, Mumbai & Surat, India',
      freeDeliveryThreshold: 0,
      standardDeliveryCharge: 80,
      heroHeadline: 'Pure Aged Oud & Botanical Attars, Distilled Without Compromise',
      heroSubheadline:
        'Small-batch alcohol-free perfume oils matured in copper degs and sandalwood vessels. Delivered across India with one-minute guest checkout.',
      promoBannerText: 'Use code HAFIZ10 for 10% off your first flacon',
      upiId: 'alhafizperfume@okicici',
      razorpayEnabled: true,
      codEnabled: false,
      newsletterSubscribersCount: 428,
    });
  }

  const existingCategories = await db.select({ value: count() }).from(categories);
  if (Number(existingCategories[0]?.value ?? 0) > 0) {
    return;
  }

  const insertedCategories = await db
    .insert(categories)
    .values([
      { name: 'Oud', slug: 'oud', description: 'Rare aged Cambodian, Hindi, and Assamese agarwood oils.', displayOrder: 1, isFeatured: true },
      { name: 'White Musk', slug: 'white-musk', description: 'Velvety, skin-close Tahara and pure ivory musks.', displayOrder: 2, isFeatured: true },
      { name: 'Black Musk', slug: 'black-musk', description: 'Deep, nocturnal resinous musks with spice and smoke.', displayOrder: 3, isFeatured: true },
      { name: 'Rose', slug: 'rose', description: 'First-harvest Taif and Kannauj Damask rose distillations.', displayOrder: 4, isFeatured: true },
      { name: 'Amber', slug: 'amber', description: 'Warm golden labdanum, saffron, and Baltic amber blends.', displayOrder: 5, isFeatured: true },
      { name: 'Floral', slug: 'floral', description: 'Jasmine sambac, mogra, and night-blooming botanicals.', displayOrder: 6, isFeatured: false },
      { name: 'Woody', slug: 'woody', description: 'Mysore sandalwood, aged cedar, and earthy vetiver roots.', displayOrder: 7, isFeatured: false },
      { name: 'Fresh', slug: 'fresh', description: 'Monsoon mitti, neroli blossom, and crisp citrus attars.', displayOrder: 8, isFeatured: false },
      { name: 'Premium Collection', slug: 'premium-collection', description: 'Single-origin collector reserve oils aged over five years.', displayOrder: 9, isFeatured: true },
      { name: 'Gift Sets', slug: 'gift-sets', description: 'Velvet presentation coffrets and curated discovery vials.', displayOrder: 10, isFeatured: true },
    ])
    .returning();

  const catMap = new Map(insertedCategories.map((c) => [c.slug, c.id]));

  const seedProducts = [
    {
      name: 'Al-Shams Royal Cambodian Oud',
      slug: 'al-shams-royal-cambodian-oud',
      description:
        'Wild-harvested Cambodian agarwood matured for seven years in dark glass. Opens with warm Kashmiri saffron before unfolding into leathery, honeyed wood with 14-hour skin longevity.',
      categoryId: catMap.get('oud') ?? null,
      fragranceFamily: 'Oud',
      intensity: 'Intense',
      topNotes: 'Kashmiri Saffron, Dried Fig',
      middleNotes: 'Aged Cambodian Oud, Warm Resin',
      baseNotes: 'Mysore Sandalwood, Dark Amber',
      discountPercent: 10,
      isFeatured: true,
      isBestSeller: true,
      isNewArrival: false,
      isGiftSet: false,
      image: '/src/assets/images/attar_royal_oud_1796980164801.jpg',
      variants: [
        { sizeLabel: '3ml', price: 1190, compareAtPrice: 1350, stockQuantity: 24, sku: 'AHP-OUD-3' },
        { sizeLabel: '6ml', price: 2150, compareAtPrice: 2400, stockQuantity: 18, sku: 'AHP-OUD-6' },
        { sizeLabel: '12ml', price: 3950, compareAtPrice: 4400, stockQuantity: 11, sku: 'AHP-OUD-12' },
        { sizeLabel: '24ml', price: 7400, compareAtPrice: 8200, stockQuantity: 5, sku: 'AHP-OUD-24' },
      ],
    },
    {
      name: 'Musk Al-Sultan White Velvet',
      slug: 'musk-al-sultan-white-velvet',
      description:
        'Our signature crystalline Tahara-style white musk oil. Clean, luminous, and softly powdery—crafted for daily prayer, office wear, and effortless layering beneath heavier ouds.',
      categoryId: catMap.get('white-musk') ?? null,
      fragranceFamily: 'White Musk',
      intensity: 'Mild',
      topNotes: 'White Lotus, Morning Dew',
      middleNotes: 'Silky White Musk, Lily of the Valley',
      baseNotes: 'Creamy Sandalwood, Soft Cashmere',
      discountPercent: 0,
      isFeatured: true,
      isBestSeller: true,
      isNewArrival: false,
      isGiftSet: false,
      image: '/src/assets/images/attar_white_musk_1796980163742.jpg',
      variants: [
        { sizeLabel: '3ml', price: 490, compareAtPrice: null, stockQuantity: 45, sku: 'AHP-WMK-3' },
        { sizeLabel: '6ml', price: 890, compareAtPrice: null, stockQuantity: 36, sku: 'AHP-WMK-6' },
        { sizeLabel: '12ml', price: 1590, compareAtPrice: null, stockQuantity: 22, sku: 'AHP-WMK-12' },
        { sizeLabel: '24ml', price: 2890, compareAtPrice: null, stockQuantity: 10, sku: 'AHP-WMK-24' },
      ],
    },
    {
      name: 'Ward Al-Taif Imperial Rose',
      slug: 'ward-al-taif-imperial-rose',
      description:
        'Hydro-distilled in traditional copper degs from dawn-picked Taif Damascus rose petals resting on a base of creamy Indian sandalwood. Radiant, regal, and deeply romantic.',
      categoryId: catMap.get('rose') ?? null,
      fragranceFamily: 'Rose',
      intensity: 'Balanced',
      topNotes: 'Taif Rose Dew, Pink Pepper',
      middleNotes: 'Damask Rose Otto, Wild Honey',
      baseNotes: 'Aged Sandalwood, Soft White Oud',
      discountPercent: 0,
      isFeatured: true,
      isBestSeller: false,
      isNewArrival: true,
      isGiftSet: false,
      image: '/src/assets/images/attar_taif_rose_1796980163556.jpg',
      variants: [
        { sizeLabel: '3ml', price: 790, compareAtPrice: null, stockQuantity: 28, sku: 'AHP-ROS-3' },
        { sizeLabel: '6ml', price: 1450, compareAtPrice: null, stockQuantity: 19, sku: 'AHP-ROS-6' },
        { sizeLabel: '12ml', price: 2690, compareAtPrice: null, stockQuantity: 14, sku: 'AHP-ROS-12' },
        { sizeLabel: '24ml', price: 4950, compareAtPrice: null, stockQuantity: 6, sku: 'AHP-ROS-24' },
      ],
    },
    {
      name: 'Misk Al-Aswad Black Onyx',
      slug: 'misk-al-aswad-black-onyx',
      description:
        'A commanding nocturnal blend of dark deer-free botanical black musk, smoked labdanum, and cracked black pepper. Leaves an unmistakable trail through evening gatherings.',
      categoryId: catMap.get('black-musk') ?? null,
      fragranceFamily: 'Black Musk',
      intensity: 'Intense',
      topNotes: 'Black Pepper, Smoked Cardamom',
      middleNotes: 'Black Musk, Incense Frankincense',
      baseNotes: 'Dark Ambergris, Charred Cedar',
      discountPercent: 12,
      isFeatured: true,
      isBestSeller: true,
      isNewArrival: false,
      isGiftSet: false,
      image: '/src/assets/images/attar_black_amber_1796980163483.jpg',
      variants: [
        { sizeLabel: '3ml', price: 650, compareAtPrice: 740, stockQuantity: 30, sku: 'AHP-BMK-3' },
        { sizeLabel: '6ml', price: 1190, compareAtPrice: 1350, stockQuantity: 21, sku: 'AHP-BMK-6' },
        { sizeLabel: '12ml', price: 2190, compareAtPrice: 2490, stockQuantity: 15, sku: 'AHP-BMK-12' },
        { sizeLabel: '24ml', price: 3990, compareAtPrice: 4500, stockQuantity: 8, sku: 'AHP-BMK-24' },
      ],
    },
    {
      name: 'Royal Emerald Discovery Coffret',
      slug: 'royal-emerald-discovery-coffret',
      description:
        'Handcrafted emerald velvet gift box housing three cut-crystal flacons (Al-Shams Oud, White Velvet Musk, and Taif Imperial Rose) alongside a carved brass applicator wand.',
      categoryId: catMap.get('gift-sets') ?? null,
      fragranceFamily: 'Oud',
      intensity: 'Balanced',
      topNotes: 'Saffron, Taif Rose, White Lotus',
      middleNotes: 'Cambodian Oud, White Musk, Honey',
      baseNotes: 'Mysore Sandalwood, Amber Resin',
      discountPercent: 15,
      isFeatured: true,
      isBestSeller: true,
      isNewArrival: true,
      isGiftSet: true,
      image: '/src/assets/images/attar_gift_coffret_1796980165510.jpg',
      variants: [
        { sizeLabel: '3 × 6ml Coffret', price: 3290, compareAtPrice: 3890, stockQuantity: 14, sku: 'AHP-GFT-18' },
        { sizeLabel: '3 × 12ml Reserve', price: 5890, compareAtPrice: 6900, stockQuantity: 7, sku: 'AHP-GFT-36' },
      ],
    },
    {
      name: 'Mukhallat Saffron & Golden Amber',
      slug: 'mukhallat-saffron-golden-amber',
      description:
        'Opulent royal mukhallat uniting Pampore red saffron threads, liquid Baltic amber resin, and warm benzoin tears. Richly spiced and velvety smooth.',
      categoryId: catMap.get('amber') ?? null,
      fragranceFamily: 'Amber',
      intensity: 'Intense',
      topNotes: 'Pampore Saffron, Bitter Orange',
      middleNotes: 'Golden Amber, Turkish Rose',
      baseNotes: 'Benzoin Siam, Roasted Tonka, Oud',
      discountPercent: 0,
      isFeatured: false,
      isBestSeller: false,
      isNewArrival: true,
      isGiftSet: false,
      image: '/src/assets/images/hero_attar_collection_1796980164104.jpg',
      variants: [
        { sizeLabel: '3ml', price: 850, compareAtPrice: null, stockQuantity: 20, sku: 'AHP-AMB-3' },
        { sizeLabel: '6ml', price: 1550, compareAtPrice: null, stockQuantity: 16, sku: 'AHP-AMB-6' },
        { sizeLabel: '12ml', price: 2850, compareAtPrice: null, stockQuantity: 9, sku: 'AHP-AMB-12' },
        { sizeLabel: '24ml', price: 5200, compareAtPrice: null, stockQuantity: 4, sku: 'AHP-AMB-24' },
      ],
    },
    {
      name: 'Mysore Sandal & Khus Vetiver',
      slug: 'mysore-sandal-khus-vetiver',
      description:
        'Calm, meditative woody attar co-distilled in Kannauj from wild North Indian khus roots and aged sandalwood heartwood. Grounding, cool, and timeless.',
      categoryId: catMap.get('woody') ?? null,
      fragranceFamily: 'Woody',
      intensity: 'Mild',
      topNotes: 'Green Cardamom, Crushed Khus',
      middleNotes: 'Wild Vetiver Root, Cedar Leaf',
      baseNotes: 'Aged Mysore Sandalwood, Moss',
      discountPercent: 0,
      isFeatured: false,
      isBestSeller: false,
      isNewArrival: false,
      isGiftSet: false,
      image: '/src/assets/images/attar_white_musk_1796980163742.jpg',
      variants: [
        { sizeLabel: '3ml', price: 550, compareAtPrice: null, stockQuantity: 32, sku: 'AHP-WDY-3' },
        { sizeLabel: '6ml', price: 990, compareAtPrice: null, stockQuantity: 26, sku: 'AHP-WDY-6' },
        { sizeLabel: '12ml', price: 1790, compareAtPrice: null, stockQuantity: 14, sku: 'AHP-WDY-12' },
        { sizeLabel: '24ml', price: 3250, compareAtPrice: null, stockQuantity: 7, sku: 'AHP-WDY-24' },
      ],
    },
    {
      name: 'Monsoon Mitti & White Neroli',
      slug: 'monsoon-mitti-white-neroli',
      description:
        'Sun-baked clay earth captured at the moment of first monsoon rain, brightened with crisp Moroccan orange blossom. Pure nostalgia in a crystal flacon.',
      categoryId: catMap.get('fresh') ?? null,
      fragranceFamily: 'Fresh',
      intensity: 'Mild',
      topNotes: 'Bergamot Peel, Moroccan Neroli',
      middleNotes: 'Baked Kannauj Clay (Mitti)',
      baseNotes: 'Pale Sandalwood, Clean Musk',
      discountPercent: 0,
      isFeatured: false,
      isBestSeller: false,
      isNewArrival: true,
      isGiftSet: false,
      image: '/src/assets/images/attar_taif_rose_1796980163556.jpg',
      variants: [
        { sizeLabel: '3ml', price: 480, compareAtPrice: null, stockQuantity: 28, sku: 'AHP-FRS-3' },
        { sizeLabel: '6ml', price: 860, compareAtPrice: null, stockQuantity: 20, sku: 'AHP-FRS-6' },
        { sizeLabel: '12ml', price: 1540, compareAtPrice: null, stockQuantity: 12, sku: 'AHP-FRS-12' },
        { sizeLabel: '24ml', price: 2790, compareAtPrice: null, stockQuantity: 5, sku: 'AHP-FRS-24' },
      ],
    },
  ];

  const insertedProducts: Array<{ id: number; name: string; slug: string }> = [];

  for (const item of seedProducts) {
    const [created] = await db
      .insert(products)
      .values({
        name: item.name,
        slug: item.slug,
        description: item.description,
        categoryId: item.categoryId,
        fragranceFamily: item.fragranceFamily,
        intensity: item.intensity,
        topNotes: item.topNotes,
        middleNotes: item.middleNotes,
        baseNotes: item.baseNotes,
        discountPercent: item.discountPercent,
        isFeatured: item.isFeatured,
        isBestSeller: item.isBestSeller,
        isNewArrival: item.isNewArrival,
        isGiftSet: item.isGiftSet,
        isActive: true,
      })
      .returning({ id: products.id, name: products.name, slug: products.slug });

    insertedProducts.push(created);

    await db.insert(productImages).values({
      productId: created.id,
      url: item.image,
      altText: item.name,
      sortOrder: 0,
    });

    await db.insert(productVariants).values(
      item.variants.map((v) => ({
        productId: created.id,
        sizeLabel: v.sizeLabel,
        price: v.price,
        compareAtPrice: v.compareAtPrice,
        stockQuantity: v.stockQuantity,
        sku: v.sku,
      })),
    );
  }

  // Reviews
  if (insertedProducts[0] && insertedProducts[1] && insertedProducts[2]) {
    await db.insert(reviews).values([
      {
        productId: insertedProducts[0].id,
        authorName: 'Tariq Mansoor, Ahmedabad',
        rating: 5,
        comment:
          'One swipe of Al-Shams Royal Cambodian Oud lasted on my sherwani collar through the entire wedding weekend. Rich saffron opening with zero harshness.',
        isApproved: true,
      },
      {
        productId: insertedProducts[1].id,
        authorName: 'Farhana Merchant, Mumbai',
        rating: 5,
        comment:
          'Musk Al-Sultan White Velvet is clean, soft, and calming. I wear it daily and layer it under rose attar for evening gatherings.',
        isApproved: true,
      },
      {
        productId: insertedProducts[2].id,
        authorName: 'Zayd Qureshi, Hyderabad',
        rating: 5,
        comment:
          'Authentic copper-deg Taif Rose character—jammy, luminous petals rather than synthetic perfume. Packaging arrived sealed and prompt.',
        isApproved: true,
      },
    ]);
  }

  // Coupons
  await db.insert(coupons).values([
    {
      code: 'HAFIZ10',
      description: '10% welcome saving on orders above ₹999',
      discountType: 'percent',
      discountValue: 10,
      minOrderAmount: 999,
      maxDiscount: 1500,
      isActive: true,
    },
    {
      code: 'EID500',
      description: 'Flat ₹500 off festive orders above ₹2,999',
      discountType: 'flat',
      discountValue: 500,
      minOrderAmount: 2999,
      maxDiscount: 500,
      isActive: true,
    },
    {
      code: 'MUSK15',
      description: '15% collector privilege above ₹2,499',
      discountType: 'percent',
      discountValue: 15,
      minOrderAmount: 2499,
      maxDiscount: 2000,
      isActive: true,
    },
  ]);

  // Community posts
  await db.insert(communityPosts).values([
    {
      title: 'Winter Reserve Batch: 7-Year Aged Cambodian Oud Now Bottled',
      body: 'Our small-lot 2019 Cambodian distillation has completed its sandalwood-vessel rest. Only 40 flacons of 12ml and 24ml are available this season.',
      postType: 'announcement',
      authorName: 'Master Perfumer, Al-Hafiz Perfume',
      isAdminPost: true,
      isApproved: true,
      replyText: '',
    },
    {
      title: 'Festive Gifting Offer: 15% Off Royal Emerald Discovery Coffret',
      body: 'Pair any Gift Coffret with code HAFIZ10 for 10% off your first flacon.',
      postType: 'offer',
      authorName: 'Al-Hafiz Perfume Atelier',
      isAdminPost: true,
      isApproved: true,
      replyText: '',
    },
    {
      title: 'Which attar layers best under Al-Shams Oud for daytime wear?',
      body: 'I love strong oud in the evening, but want something softer for daytime office meetings that still stays warm.',
      postType: 'question',
      authorName: 'Imran Patel, Surat',
      isAdminPost: false,
      isApproved: true,
      replyText:
        'Apply one drop of Musk Al-Sultan White Velvet on your wrists first, then half a swipe of Al-Shams Oud—it softens the smoke into creamy sandalwood.',
    },
  ]);

  // Seed one realistic recent order for shopkeeper dashboard visibility
  const [seedCust] = await db
    .insert(customers)
    .values({
      name: 'Aarav Desai',
      phone: '9825411220',
      email: '',
      address: '14 Gulmohar Courtyard, Navrangpura',
      city: 'Ahmedabad',
      state: 'Gujarat',
      pincode: '380009',
      totalOrders: 1,
      totalSpent: 2150,
    })
    .returning();

  const [seedOrd] = await db
    .insert(orders)
    .values({
      orderCode: 'AHP-10421',
      customerId: seedCust.id,
      customerName: 'Aarav Desai',
      customerPhone: '9825411220',
      deliveryAddress: '14 Gulmohar Courtyard, Navrangpura',
      city: 'Ahmedabad',
      state: 'Gujarat',
      pincode: '380009',
      orderNotes: 'Please include brass applicator sample.',
      subtotal: 2150,
      deliveryCharge: 0,
      discountAmount: 0,
      couponCode: '',
      totalAmount: 2150,
      paymentMethod: 'COD',
      paymentStatus: 'pending',
      orderStatus: 'Confirmed',
      upiReference: '',
    })
    .returning();

  await db.insert(orderItems).values({
    orderId: seedOrd.id,
    productId: insertedProducts[0]?.id ?? null,
    variantId: null,
    productName: 'Al-Shams Royal Cambodian Oud',
    sizeLabel: '6ml',
    unitPrice: 2150,
    quantity: 1,
    lineTotal: 2150,
  });

  await db.insert(payments).values({
    orderId: seedOrd.id,
    provider: 'cod',
    providerOrderId: 'AHP-10421',
    providerPaymentId: '',
    signatureVerified: false,
    amount: 2150,
    status: 'created',
  });
}
