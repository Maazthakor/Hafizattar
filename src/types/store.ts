import type { SiteContent } from '../lib/siteContent.ts';

export interface CategoryDTO {
  id: number;
  name: string;
  slug: string;
  description: string;
  displayOrder: number;
  isFeatured: boolean;
}

export interface ProductImageDTO {
  id: number;
  productId: number;
  url: string;
  altText: string;
  sortOrder: number;
}

export interface ProductVariantDTO {
  id: number;
  productId: number;
  sizeLabel: string;
  price: number;
  compareAtPrice: number | null;
  stockQuantity: number;
  sku: string;
}

export interface ReviewDTO {
  id: number;
  productId: number;
  authorName: string;
  rating: number;
  comment: string;
  isApproved: boolean;
  createdAt: string;
}

export interface LatestReviewDTO extends ReviewDTO {
  productName: string;
  productSlug: string;
}

export interface ProductDTO {
  id: number;
  name: string;
  slug: string;
  description: string;
  categoryId: number | null;
  categoryName: string;
  fragranceFamily: string;
  intensity: string;
  topNotes: string;
  middleNotes: string;
  baseNotes: string;
  longevity?: string;
  discountPercent: number;
  isFeatured: boolean;
  isBestSeller: boolean;
  isNewArrival: boolean;
  isGiftSet: boolean;
  isActive: boolean;
  images: ProductImageDTO[];
  variants: ProductVariantDTO[];
  reviews: ReviewDTO[];
}

export interface AbandonedCartDTO {
  id: number;
  customerName: string;
  customerPhone: string;
  itemsSummary: string;
  subtotal: number;
  status: 'open' | 'recovered' | 'dismissed';
  createdAt: string;
  updatedAt: string;
}

export interface CommunityPostDTO {
  id: number;
  title: string;
  body: string;
  postType: 'announcement' | 'offer' | 'question' | 'review';
  authorName: string;
  isAdminPost: boolean;
  isApproved: boolean;
  replyText: string;
  createdAt: string;
}

export interface ShopSettingsDTO {
  id: number;
  shopName: string;
  tagline: string;
  whatsappNumber: string;
  phoneDisplay?: string;
  supportEmail: string;
  address: string;
  businessHours?: string;
  storeState?: string;
  sameStateDeliveryDays?: string;
  otherStateDeliveryDays?: string;
  freeDeliveryThreshold: number;
  standardDeliveryCharge: number;
  headerNavCollection?: string;
  headerNavFinder?: string;
  headerNavGifts?: string;
  headerNavCommunity?: string;
  headerNavAdmin?: string;
  headerBagLabel?: string;
  heroEyebrow?: string;
  heroHeadline: string;
  heroSubheadline: string;
  heroCtaText?: string;
  heroSecondaryCtaText?: string;
  heroHighlights?: string;
  promoBannerText: string;
  footerDescription?: string;
  footerNewsletterTitle?: string;
  footerNewsletterSubtitle?: string;
  footerBottomText?: string;
  footerCopyrightText?: string;
  instagramUrl?: string;
  facebookUrl?: string;
  youtubeUrl?: string;
  whyPoint1Title?: string;
  whyPoint1Body?: string;
  whyPoint2Title?: string;
  whyPoint2Body?: string;
  whyPoint3Title?: string;
  whyPoint3Body?: string;
  aboutTitle?: string;
  aboutBody?: string;
  aboutLocation?: string;
  aboutImageUrl?: string;
  upiId: string;
  upiQrImageUrl?: string;
  razorpayEnabled: boolean;
  codEnabled: boolean;
  newsletterSubscribersCount: number;
  /** Website Editor content; missing entries use the defaults in lib/siteContent. */
  siteContent?: Partial<SiteContent>;
}

export interface ConciergeFaqDTO {
  id: number;
  keywords: string;
  answerEn: string;
  answerHi: string;
  answerGu: string;
  sortOrder: number;
  isActive: boolean;
}

export interface CartItem {
  productId: number;
  variantId: number;
  productName: string;
  slug: string;
  sizeLabel: string;
  unitPrice: number;
  imageUrl: string;
  quantity: number;
  maxStock: number;
  testerVial?: string;
}

export interface OrderItemDTO {
  id: number;
  orderId: number;
  productId: number | null;
  variantId: number | null;
  productName: string;
  sizeLabel: string;
  unitPrice: number;
  quantity: number;
  lineTotal: number;
}

export interface OrderDTO {
  id: number;
  orderCode: string;
  customerName: string;
  customerPhone: string;
  deliveryAddress: string;
  city: string;
  state: string;
  pincode: string;
  orderNotes: string;
  subtotal: number;
  deliveryCharge: number;
  discountAmount: number;
  couponCode: string;
  totalAmount: number;
  paymentMethod: 'COD' | 'UPI' | 'RAZORPAY';
  paymentStatus: 'pending' | 'paid' | 'failed' | 'refunded';
  orderStatus: 'Pending' | 'Confirmed' | 'Processing' | 'Shipped' | 'Delivered' | 'Cancelled';
  upiReference: string;
  courierName: string;
  trackingNumber: string;
  /** Private to the shop. Shown only in the dashboard. */
  internalNote: string;
  createdAt: string;
  items: OrderItemDTO[];
}

export interface AdminUserDTO {
  id: number;
  uid: string;
  email: string;
  displayName: string;
  role: 'super_admin' | 'shopkeeper';
  createdAt: string;
}

export interface AISuggestedProduct {
  suggestedName: string;
  suggestedCategory: string;
  fragranceFamily: string;
  intensity: 'Mild' | 'Balanced' | 'Intense';
  topNotes: string;
  middleNotes: string;
  baseNotes: string;
  suggestedDescription: string;
  suggestedPrice3ml: number;
  suggestedPrice6ml: number;
  suggestedPrice12ml: number;
  suggestedPrice24ml: number;
}
