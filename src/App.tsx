import { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Clock,
  Eye,
  Heart,
  Loader2,
  Mail,
  MapPin,
  MessageCircle,
  PackageSearch,
  Scale,
  Search,
  Send,
  ShieldCheck,
  Sparkles,
  X,
} from 'lucide-react';
import { AnimatePresence, motion, useAnimation, useReducedMotion } from 'motion/react';
import { ClickRippleLayer } from './components/ClickRippleLayer';
import { CustomCursorRing } from './components/CustomCursorRing';
import { HeroAmbientBokeh } from './components/HeroAmbientBokeh';
import { LayeringGuideSection } from './components/LayeringGuideSection';
import { ProductCard } from './components/ProductCard';
import { TopBar } from './components/TopBar';
import { triggerCartFlyAnimation } from './lib/cartFlyAnimation';
import { triggerParticleBurst } from './lib/particleBurst';
import { playFlaconAddFeedback } from './lib/sensoryFeedback';
import { formatINR, getResponsiveSrcSet } from './lib/imageUtils';
import type {
  CartItem,
  CategoryDTO,
  CommunityPostDTO,
  ConciergeFaqDTO,
  LatestReviewDTO,
  ProductDTO,
  ProductVariantDTO,
  ShopSettingsDTO,
} from './types/store';

const CartCheckoutDrawer = lazy(() =>
  import('./components/CartCheckoutDrawer').then((m) => ({ default: m.CartCheckoutDrawer })),
);
const CompareModal = lazy(() =>
  import('./components/CompareModal').then((m) => ({ default: m.CompareModal })),
);
const FragranceFinderModal = lazy(() =>
  import('./components/FragranceFinderModal').then((m) => ({ default: m.FragranceFinderModal })),
);
const OrderTrackerModal = lazy(() =>
  import('./components/OrderTrackerModal').then((m) => ({ default: m.OrderTrackerModal })),
);
const ProductDetailModal = lazy(() =>
  import('./components/ProductDetailModal').then((m) => ({ default: m.ProductDetailModal })),
);
const QuickViewModal = lazy(() =>
  import('./components/QuickViewModal').then((m) => ({ default: m.QuickViewModal })),
);
const ProductShareModal = lazy(() =>
  import('./components/ProductShareModal').then((m) => ({ default: m.ProductShareModal })),
);
const ShopkeeperDashboard = lazy(() =>
  import('./components/ShopkeeperDashboard').then((m) => ({ default: m.ShopkeeperDashboard })),
);
const PolicyModal = lazy(() =>
  import('./components/PolicyModal').then((m) => ({ default: m.PolicyModal })),
);
const AboutPageModal = lazy(() =>
  import('./components/AboutPageModal').then((m) => ({ default: m.AboutPageModal })),
);
const BlogView = lazy(() =>
  import('./components/BlogView').then((m) => ({ default: m.BlogView })),
);
const AttarConciergeChat = lazy(() =>
  import('./components/AttarConciergeChat').then((m) => ({ default: m.AttarConciergeChat })),
);
import type { PolicyKey } from './components/PolicyModal';

const CART_STORAGE_KEY = 'al_hafiz_cart_v1';
const LEGACY_CART_STORAGE_KEY = 'noor_al_oud_cart_v1';
const WISHLIST_STORAGE_KEY = 'al_hafiz_wishlist_v1';
const LEGACY_WISHLIST_STORAGE_KEY = 'noor_al_oud_wishlist_v1';

function ModalFallback() {
  return (
    <div
      className="fixed inset-0 z-50 bg-[#0B0E0D]/45 backdrop-blur-xs flex items-center justify-center"
      aria-label="Loading"
    >
      <div className="bg-[#FFFFFF] border border-[#141715]/10 rounded-xl px-5 py-3.5 shadow-xl flex items-center gap-2.5 text-xs font-medium text-[#141715]">
        <Loader2 className="w-4 h-4 animate-spin text-[#0B3B2B]" />
        <span>Loading...</span>
      </div>
    </div>
  );
}

export default function App() {
  const prefersReducedMotion = useReducedMotion();
  const [activeView, setActiveView] = useState<'store' | 'admin'>('store');
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  const [settings, setSettings] = useState<ShopSettingsDTO>({
    id: 1,
    shopName: 'Al-Hafiz Perfume',
    tagline: 'Pure Artisanal Arabic Attars & Aged Oud Oils',
    whatsappNumber: '',
    phoneDisplay: '',
    supportEmail: '',
    address: '',
    businessHours: '',
    storeState: 'Gujarat',
    sameStateDeliveryDays: '2–4',
    otherStateDeliveryDays: '4–7',
    freeDeliveryThreshold: 0,
    standardDeliveryCharge: 100,
    headerNavCollection: 'Collection',
    headerNavFinder: 'Fragrance Finder',
    headerNavGifts: 'Gift Sets',
    headerNavCommunity: 'Community',
    headerNavAdmin: 'Shopkeeper',
    headerBagLabel: 'Bag',
    heroEyebrow: '',
    heroHeadline: 'Pure Aged Oud & Botanical Attars, Distilled Without Compromise',
    heroSubheadline:
      'Small-batch alcohol-free perfume oils matured in copper degs and sandalwood vessels. Delivered across India with one-minute guest checkout.',
    heroCtaText: 'Explore Collection',
    heroSecondaryCtaText: 'Fragrance Finder',
    heroHighlights: '100% Alcohol-Free Oils · 3ml to 24ml Crystal Flacons · One-Minute Guest Checkout',
    promoBannerText: '',
    footerDescription: '',
    footerNewsletterTitle: 'Private Reserve Batch Alerts',
    footerNewsletterSubtitle: 'Receive seasonal Taif rose harvest & aged oud release notes.',
    footerBottomText: 'Pure Alcohol-Free Attars · Razorpay & UPI Online Checkout',
    footerCopyrightText: '',
    instagramUrl: '',
    facebookUrl: '',
    youtubeUrl: '',
    upiId: '',
    upiQrImageUrl: '',
    razorpayEnabled: true,
    codEnabled: false,
    newsletterSubscribersCount: 0,
  });
  const [categories, setCategories] = useState<CategoryDTO[]>([]);
  const [products, setProducts] = useState<ProductDTO[]>([]);
  const [bestSellerProductIds, setBestSellerProductIds] = useState<number[]>([]);
  const [latestReviews, setLatestReviews] = useState<LatestReviewDTO[]>([]);
  const [faqs, setFaqs] = useState<ConciergeFaqDTO[]>([]);
  const [communityPosts, setCommunityPosts] = useState<CommunityPostDTO[]>([]);
  const [razorpayConfigured, setRazorpayConfigured] = useState(false);

  // Storefront interactive state
  const [promoDismissed, setPromoDismissed] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [activeFilter, setActiveFilter] = useState<string>('all');
  const [sortBy, setSortBy] = useState<'featured' | 'price-asc' | 'price-desc'>('featured');
  const [wishlistOnly, setWishlistOnly] = useState(false);

  const [cart, setCart] = useState<CartItem[]>(() => {
    try {
      const saved =
        localStorage.getItem(CART_STORAGE_KEY) ?? localStorage.getItem(LEGACY_CART_STORAGE_KEY);
      return saved ? (JSON.parse(saved) as CartItem[]) : [];
    } catch {
      return [];
    }
  });

  const [wishlistIds, setWishlistIds] = useState<number[]>(() => {
    try {
      const saved =
        localStorage.getItem(WISHLIST_STORAGE_KEY) ??
        localStorage.getItem(LEGACY_WISHLIST_STORAGE_KEY);
      return saved ? (JSON.parse(saved) as number[]) : [];
    } catch {
      return [];
    }
  });

  const [compareIds, setCompareIds] = useState<number[]>([]);

  // Modals & Drawers
  const [selectedProduct, setSelectedProduct] = useState<ProductDTO | null>(null);
  const [quickViewProduct, setQuickViewProduct] = useState<ProductDTO | null>(null);
  const [initialDetailSize, setInitialDetailSize] = useState<string | undefined>(undefined);
  const [shareTarget, setShareTarget] = useState<{
    product: ProductDTO;
    variant?: ProductVariantDTO;
  } | null>(null);
  const [showBag, setShowBag] = useState(false);
  const [showFinder, setShowFinder] = useState(false);
  const [showCompare, setShowCompare] = useState(false);
  const [showTracker, setShowTracker] = useState(false);
  const [activePolicy, setActivePolicy] = useState<PolicyKey | null>(null);
  const [showAbout, setShowAbout] = useState(false);
  const [showBlog, setShowBlog] = useState(false);
  const [activeBlogSlug, setActiveBlogSlug] = useState<string | null>(null);
  const [showConcierge, setShowConcierge] = useState(false);
  const [hasOpenedConcierge, setHasOpenedConcierge] = useState(false);
  const [cartFeedback, setCartFeedback] = useState('');
  const [cartPulseKey, setCartPulseKey] = useState(0);
  const toastTimerRef = useRef<number | null>(null);

  // Community question form
  const [questionAuthor, setQuestionAuthor] = useState('');
  const [questionTitle, setQuestionTitle] = useState('');
  const [questionBody, setQuestionBody] = useState('');
  const [questionFeedback, setQuestionFeedback] = useState('');

  // Newsletter form
  const [newsletterEmail, setNewsletterEmail] = useState('');
  const [newsletterMsg, setNewsletterMsg] = useState('');

  useEffect(() => {
    try {
      localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(cart));
    } catch {
      // ignore storage quota
    }
  }, [cart]);

  const wishlistBadgeControls = useAnimation();
  const wishlistHeartControls = useAnimation();
  const prevWishlistCountRef = useRef(wishlistIds.length);

  useEffect(() => {
    try {
      localStorage.setItem(WISHLIST_STORAGE_KEY, JSON.stringify(wishlistIds));
    } catch {
      // ignore storage quota
    }
  }, [wishlistIds]);

  useEffect(() => {
    const prev = prevWishlistCountRef.current;
    const next = wishlistIds.length;
    prevWishlistCountRef.current = next;
    if (prev === next || prefersReducedMotion) return;

    const added = next > prev;
    wishlistBadgeControls.stop();
    wishlistBadgeControls.set({ scale: added ? 0.52 : 1.28, y: added ? -6 : 3 });
    void wishlistBadgeControls.start({
      scale: 1,
      y: 0,
      transition: { type: 'spring', stiffness: 480, damping: 14, mass: 0.68 },
    });

    wishlistHeartControls.stop();
    wishlistHeartControls.set({ scale: added ? 1.38 : 0.78 });
    void wishlistHeartControls.start({
      scale: 1,
      transition: { type: 'spring', stiffness: 460, damping: 13, mass: 0.65 },
    });
  }, [wishlistIds.length, prefersReducedMotion, wishlistBadgeControls, wishlistHeartControls]);

  const fetchStorefront = useCallback(async () => {
    try {
      setLoadError('');
      const res = await fetch('/api/storefront');
      if (!res.ok) throw new Error('Unable to load storefront catalog.');
      const data = await res.json();
      if (data.settings) setSettings(data.settings);
      setCategories(data.categories || []);
      setProducts(data.products || []);
      setBestSellerProductIds(Array.isArray(data.bestSellerProductIds) ? data.bestSellerProductIds : []);
      setLatestReviews(Array.isArray(data.latestReviews) ? data.latestReviews : []);
      setFaqs(data.faqs || []);
      setCommunityPosts(data.communityPosts || []);
      setRazorpayConfigured(Boolean(data.razorpayConfigured));

      // Deep-link support for /product/:slug, /about, /blog, /blog/:slug, policies, or ?track=ORDER_CODE
      const params = new URLSearchParams(window.location.search);
      const pathname = window.location.pathname;
      const pathProductMatch = pathname.match(/^\/product\/([^/]+)\/?$/);
      const slugParam = pathProductMatch ? decodeURIComponent(pathProductMatch[1]) : params.get('product');
      const sizeParam = params.get('size') || undefined;
      if (slugParam && Array.isArray(data.products)) {
        const match = (data.products as ProductDTO[]).find((p) => p.slug === slugParam);
        if (match) {
          setInitialDetailSize(sizeParam);
          setSelectedProduct(match);
        }
      }
      const policyMap: Record<string, PolicyKey> = {
        '/privacy': 'privacy',
        '/refund': 'refund',
        '/shipping': 'shipping',
        '/terms': 'terms',
      };
      if (policyMap[pathname]) {
        setActivePolicy(policyMap[pathname]);
      }
      if (pathname === '/about') {
        setShowAbout(true);
      }
      const blogMatch = pathname.match(/^\/blog(?:\/([^/]+))?\/?$/);
      if (blogMatch) {
        setShowBlog(true);
        setActiveBlogSlug(blogMatch[1] ? decodeURIComponent(blogMatch[1]) : null);
      }
      if (params.get('track')) {
        setShowTracker(true);
      }
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Unable to load storefront.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchStorefront();
  }, [fetchStorefront]);

  // Keep modal state synced with browser back/forward navigation
  useEffect(() => {
    const onPopState = () => {
      const pathname = window.location.pathname;
      const productMatch = pathname.match(/^\/product\/([^/]+)\/?$/);
      if (productMatch) {
        const slug = decodeURIComponent(productMatch[1]);
        const found = products.find((p) => p.slug === slug) ?? null;
        setSelectedProduct(found);
        setActivePolicy(null);
        setShowAbout(false);
        setShowBlog(false);
        setActiveBlogSlug(null);
        return;
      }
      const policyMap: Record<string, PolicyKey> = {
        '/privacy': 'privacy',
        '/refund': 'refund',
        '/shipping': 'shipping',
        '/terms': 'terms',
      };
      if (policyMap[pathname]) {
        setSelectedProduct(null);
        setActivePolicy(policyMap[pathname]);
        setShowAbout(false);
        setShowBlog(false);
        setActiveBlogSlug(null);
        return;
      }
      if (pathname === '/about') {
        setSelectedProduct(null);
        setActivePolicy(null);
        setShowAbout(true);
        setShowBlog(false);
        setActiveBlogSlug(null);
        return;
      }
      const blogMatch = pathname.match(/^\/blog(?:\/([^/]+))?\/?$/);
      if (blogMatch) {
        setSelectedProduct(null);
        setActivePolicy(null);
        setShowAbout(false);
        setShowBlog(true);
        setActiveBlogSlug(blogMatch[1] ? decodeURIComponent(blogMatch[1]) : null);
        return;
      }
      setSelectedProduct(null);
      setActivePolicy(null);
      setShowAbout(false);
      setShowBlog(false);
      setActiveBlogSlug(null);
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, [products]);

  // Dynamic SEO title, Open Graph image tags, canonical URL & Product JSON-LD structured data
  useEffect(() => {
    const origin = window.location.origin;
    const defaultTitle = `${settings.shopName} — Artisanal Arabic Attars & Perfume Oils`;
    const defaultDesc = (settings.heroSubheadline || settings.tagline).slice(0, 155);
    const defaultOgImage = `${origin}/api/og/default`;

    const setMeta = (selector: string, attrs: Record<string, string>, content: string) => {
      let el = document.head.querySelector(selector);
      if (!el) {
        el = document.createElement('meta');
        for (const [k, v] of Object.entries(attrs)) {
          el.setAttribute(k, v);
        }
        document.head.appendChild(el);
      }
      el.setAttribute('content', content);
    };

    const setCanonical = (href: string) => {
      let link = document.head.querySelector('link[rel="canonical"]');
      if (!link) {
        link = document.createElement('link');
        link.setAttribute('rel', 'canonical');
        document.head.appendChild(link);
      }
      link.setAttribute('href', href);
    };

    const scriptId = 'product-jsonld-seo';
    document.getElementById(scriptId)?.remove();

    if (selectedProduct) {
      const minPrice = selectedProduct.variants[0]?.price ?? 0;
      const productUrl = `${origin}/product/${encodeURIComponent(selectedProduct.slug)}`;
      const ogImageUrl = `${origin}/api/og/product/${encodeURIComponent(selectedProduct.slug)}`;
      const title = `${selectedProduct.name} — ₹${minPrice.toLocaleString('en-IN')} | ${settings.shopName}`;
      const desc = selectedProduct.description.slice(0, 155);
      const alt = `${selectedProduct.name} — ${settings.shopName}`;

      document.title = title;
      setCanonical(productUrl);
      setMeta('meta[name="description"]', { name: 'description' }, desc);
      setMeta('meta[property="og:type"]', { property: 'og:type' }, 'product');
      setMeta('meta[property="og:title"]', { property: 'og:title' }, title);
      setMeta('meta[property="og:description"]', { property: 'og:description' }, desc);
      setMeta('meta[property="og:url"]', { property: 'og:url' }, productUrl);
      setMeta('meta[property="og:image"]', { property: 'og:image' }, ogImageUrl);
      setMeta('meta[property="og:image:alt"]', { property: 'og:image:alt' }, alt);
      setMeta('meta[name="twitter:title"]', { name: 'twitter:title' }, title);
      setMeta('meta[name="twitter:description"]', { name: 'twitter:description' }, desc);
      setMeta('meta[name="twitter:image"]', { name: 'twitter:image' }, ogImageUrl);
      setMeta('meta[name="twitter:image:alt"]', { name: 'twitter:image:alt' }, alt);

      const schema = {
        '@context': 'https://schema.org',
        '@type': 'Product',
        name: selectedProduct.name,
        description: desc,
        image: [ogImageUrl],
        brand: { '@type': 'Brand', name: settings.shopName },
        offers: {
          '@type': 'AggregateOffer',
          priceCurrency: 'INR',
          lowPrice: minPrice,
          highPrice: selectedProduct.variants[selectedProduct.variants.length - 1]?.price ?? minPrice,
          offerCount: selectedProduct.variants.length,
          url: productUrl,
          availability: selectedProduct.variants.some((v) => v.stockQuantity > 0)
            ? 'https://schema.org/InStock'
            : 'https://schema.org/OutOfStock',
        },
      };
      const script = document.createElement('script');
      script.id = scriptId;
      script.type = 'application/ld+json';
      script.text = JSON.stringify(schema);
      document.head.appendChild(script);
    } else {
      const homeUrl = `${origin}/`;
      document.title = defaultTitle;
      setCanonical(homeUrl);
      setMeta('meta[name="description"]', { name: 'description' }, defaultDesc);
      setMeta('meta[property="og:type"]', { property: 'og:type' }, 'website');
      setMeta('meta[property="og:title"]', { property: 'og:title' }, defaultTitle);
      setMeta('meta[property="og:description"]', { property: 'og:description' }, defaultDesc);
      setMeta('meta[property="og:url"]', { property: 'og:url' }, homeUrl);
      setMeta('meta[property="og:image"]', { property: 'og:image' }, defaultOgImage);
      setMeta('meta[property="og:image:alt"]', { property: 'og:image:alt' }, `${settings.shopName} — Artisanal Arabic Attars`);
      setMeta('meta[name="twitter:title"]', { name: 'twitter:title' }, defaultTitle);
      setMeta('meta[name="twitter:description"]', { name: 'twitter:description' }, defaultDesc);
      setMeta('meta[name="twitter:image"]', { name: 'twitter:image' }, defaultOgImage);
      setMeta('meta[name="twitter:image:alt"]', { name: 'twitter:image:alt' }, `${settings.shopName} — Artisanal Arabic Attars`);
    }

    return () => {
      document.getElementById(scriptId)?.remove();
    };
  }, [selectedProduct, settings.shopName, settings.heroSubheadline, settings.tagline]);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    };
  }, []);

  const handleAddToCart = useCallback(
    (
      product: ProductDTO,
      variant: ProductVariantDTO,
      qty: number,
      sourceEl?: HTMLElement | null,
      testerVial?: string,
    ) => {
      if (variant.stockQuantity <= 0) return;
      const cleanTester = testerVial?.trim() || undefined;
      setCart((prev) => {
        const existing = prev.find((i) => i.variantId === variant.id);
        if (existing) {
          return prev.map((i) =>
            i.variantId === variant.id
              ? {
                  ...i,
                  quantity: Math.min(variant.stockQuantity, i.quantity + qty),
                  testerVial: cleanTester ?? i.testerVial,
                }
              : i,
          );
        }
        return [
          ...prev,
          {
            productId: product.id,
            variantId: variant.id,
            productName: product.name,
            slug: product.slug,
            sizeLabel: variant.sizeLabel,
            unitPrice: variant.price,
            imageUrl: product.images[0]?.url ?? '',
            quantity: Math.min(variant.stockQuantity, qty),
            maxStock: variant.stockQuantity,
            ...(cleanTester ? { testerVial: cleanTester } : {}),
          },
        ];
      });
      const originEl =
        sourceEl ??
        (document.activeElement instanceof HTMLElement ? document.activeElement : null);
      const didFly = triggerCartFlyAnimation(originEl, () => {
        setCartPulseKey((k) => k + 1);
      });
      if (!didFly) {
        setCartPulseKey((k) => k + 1);
      }
      playFlaconAddFeedback();
      setCartFeedback(
        cleanTester
          ? `Added ${product.name} (${variant.sizeLabel}) + free 1ml ${cleanTester} tester`
          : `Added ${product.name} (${variant.sizeLabel}) to bag`,
      );
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
      toastTimerRef.current = window.setTimeout(() => setCartFeedback(''), 2600);
    },
    [],
  );

  const handleToggleWishlist = useCallback((productId: number) => {
    setWishlistIds((prev) =>
      prev.includes(productId) ? prev.filter((id) => id !== productId) : [...prev, productId],
    );
  }, []);

  const handleToggleCompare = useCallback((productId: number) => {
    setCompareIds((prev) => {
      if (prev.includes(productId)) return prev.filter((id) => id !== productId);
      if (prev.length >= 3) return [...prev.slice(1), productId];
      return [...prev, productId];
    });
  }, []);

  const handleOpenDetail = useCallback((product: ProductDTO) => {
    setInitialDetailSize(undefined);
    setSelectedProduct(product);
    const nextPath = `/product/${encodeURIComponent(product.slug)}`;
    if (window.location.pathname !== nextPath) {
      window.history.pushState({ productSlug: product.slug }, '', nextPath);
    }
  }, []);

  const handleCloseDetail = useCallback(() => {
    setSelectedProduct(null);
    setInitialDetailSize(undefined);
    if (window.location.pathname.startsWith('/product/')) {
      window.history.pushState({}, '', '/');
    }
  }, []);

  const handleOpenPolicy = useCallback((policy: PolicyKey) => {
    setActivePolicy(policy);
    const nextPath = `/${policy}`;
    if (window.location.pathname !== nextPath) {
      window.history.pushState({ policy }, '', nextPath);
    }
  }, []);

  const handleClosePolicy = useCallback(() => {
    setActivePolicy(null);
    if (['/privacy', '/refund', '/shipping', '/terms'].includes(window.location.pathname)) {
      window.history.pushState({}, '', '/');
    }
  }, []);

  const handleOpenAbout = useCallback(() => {
    setShowAbout(true);
    if (window.location.pathname !== '/about') {
      window.history.pushState({ page: 'about' }, '', '/about');
    }
  }, []);

  const handleCloseAbout = useCallback(() => {
    setShowAbout(false);
    if (window.location.pathname === '/about') {
      window.history.pushState({}, '', '/');
    }
  }, []);

  const handleOpenBlog = useCallback((slug: string | null = null) => {
    setShowBlog(true);
    setActiveBlogSlug(slug);
    const nextPath = slug ? `/blog/${encodeURIComponent(slug)}` : '/blog';
    if (window.location.pathname !== nextPath) {
      window.history.pushState({ page: 'blog', slug }, '', nextPath);
    }
  }, []);

  const handleCloseBlog = useCallback(() => {
    setShowBlog(false);
    setActiveBlogSlug(null);
    if (window.location.pathname.startsWith('/blog')) {
      window.history.pushState({}, '', '/');
    }
  }, []);

  const handleShareProduct = useCallback((product: ProductDTO, variant?: ProductVariantDTO) => {
    setShareTarget({ product, variant });
  }, []);

  const hasActiveFilters =
    Boolean(searchQuery.trim()) || activeFilter !== 'all' || wishlistOnly;

  const handleResetFilters = () => {
    setSearchQuery('');
    setActiveFilter('all');
    setWishlistOnly(false);
  };

  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    let list = products.filter((p) => {
      if (wishlistOnly && !wishlistIds.includes(p.id)) return false;
      if (activeFilter === 'best-sellers' && !p.isBestSeller) return false;
      else if (activeFilter === 'new-arrivals' && !p.isNewArrival) return false;
      else if (activeFilter === 'gift-sets' && !p.isGiftSet && p.categoryName !== 'Gift Sets')
        return false;
      else if (
        activeFilter !== 'all' &&
        activeFilter !== 'best-sellers' &&
        activeFilter !== 'new-arrivals' &&
        activeFilter !== 'gift-sets'
      ) {
        const matchCat = p.categoryName.toLowerCase() === activeFilter.toLowerCase();
        const matchFam = p.fragranceFamily.toLowerCase() === activeFilter.toLowerCase();
        if (!matchCat && !matchFam) return false;
      }

      if (q) {
        const hay = `${p.name} ${p.description} ${p.fragranceFamily} ${p.topNotes} ${p.middleNotes} ${p.baseNotes} ${p.categoryName}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    if (sortBy === 'price-asc') {
      list = [...list].sort(
        (a, b) => (a.variants[0]?.price ?? 0) - (b.variants[0]?.price ?? 0),
      );
    } else if (sortBy === 'price-desc') {
      list = [...list].sort(
        (a, b) => (b.variants[0]?.price ?? 0) - (a.variants[0]?.price ?? 0),
      );
    } else {
      list = [...list].sort((a, b) => Number(b.isFeatured) - Number(a.isFeatured));
    }
    return list;
  }, [products, searchQuery, activeFilter, sortBy, wishlistOnly, wishlistIds]);

  const giftCoffrets = useMemo(
    () => products.filter((p) => p.isGiftSet || p.categoryName === 'Gift Sets'),
    [products],
  );

  // Best Sellers: real sales counts first, then featured/best-seller fallback (max 4)
  const bestSellers = useMemo(() => {
    const picked: ProductDTO[] = [];
    const seen = new Set<number>();
    const pushIfNew = (p?: ProductDTO) => {
      if (p && !seen.has(p.id) && picked.length < 4) {
        seen.add(p.id);
        picked.push(p);
      }
    };
    for (const id of bestSellerProductIds) {
      pushIfNew(products.find((p) => p.id === id));
    }
    if (picked.length < 4) {
      for (const p of products) {
        if (p.isBestSeller) pushIfNew(p);
      }
    }
    if (picked.length < 4) {
      for (const p of products) {
        if (p.isFeatured) pushIfNew(p);
      }
    }
    if (picked.length < 4) {
      for (const p of products) {
        pushIfNew(p);
      }
    }
    return picked;
  }, [products, bestSellerProductIds]);

  const scentTiles = useMemo(() => {
    const defs = [
      { key: 'Oud', label: 'Oud', desc: 'Woody & rich' },
      { key: 'Musk', label: 'Musk', desc: 'Clean & soft' },
      { key: 'Rose', label: 'Rose', desc: 'Floral & classic' },
      { key: 'Floral', label: 'Floral', desc: 'Fresh petals' },
      { key: 'gift-sets', label: 'Gift Sets', desc: 'Boxes & samples' },
    ];
    return defs.map((tile) => {
      const catMatch = categories.find(
        (c) => c.name.toLowerCase() === tile.label.toLowerCase(),
      );
      const count = products.filter((p) => {
        if (tile.key === 'gift-sets') return p.isGiftSet || p.categoryName.toLowerCase().includes('gift');
        return (
          p.fragranceFamily.toLowerCase().includes(tile.key.toLowerCase()) ||
          p.categoryName.toLowerCase().includes(tile.key.toLowerCase())
        );
      }).length;
      return {
        ...tile,
        filterValue: tile.key === 'gift-sets' ? 'gift-sets' : catMatch?.name ?? tile.key,
        count,
      };
    });
  }, [categories, products]);

  const whyPoints = useMemo(() => {
    return [
      { title: settings.whyPoint1Title?.trim() || '', body: settings.whyPoint1Body?.trim() || '' },
      { title: settings.whyPoint2Title?.trim() || '', body: settings.whyPoint2Body?.trim() || '' },
      { title: settings.whyPoint3Title?.trim() || '', body: settings.whyPoint3Body?.trim() || '' },
    ].filter((pt) => pt.title || pt.body);
  }, [settings]);

  const handleSelectScentTile = (filterVal: string) => {
    setActiveFilter(filterVal);
    setWishlistOnly(false);
    setSearchQuery('');
    document.getElementById('collection')?.scrollIntoView({ behavior: 'smooth' });
  };

  const testerProductNames = useMemo(
    () => products.map((p) => p.name),
    [products],
  );

  const comparedProducts = useMemo(
    () => products.filter((p) => compareIds.includes(p.id)),
    [products, compareIds],
  );

  const cartCount = cart.reduce((sum, item) => sum + item.quantity, 0);

  const handleNavigateSection = (sectionId: string) => {
    setActiveView('store');
    if (sectionId === 'top') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    setTimeout(() => {
      document.getElementById(sectionId)?.scrollIntoView({ behavior: 'smooth' });
    }, 40);
  };

  const handleAskCommunity = async (e: React.FormEvent) => {
    e.preventDefault();
    setQuestionFeedback('');
    try {
      const res = await fetch('/api/community', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          authorName: questionAuthor,
          title: questionTitle,
          body: questionBody,
        }),
      });
      if (!res.ok) throw new Error('Unable to submit question.');
      setQuestionAuthor('');
      setQuestionTitle('');
      setQuestionBody('');
      setQuestionFeedback('Your question has been submitted and will appear once approved by our team.');
      fetchStorefront();
    } catch {
      setQuestionFeedback('Could not post right now. Please try again.');
    }
  };

  const handleNewsletter = async (e: React.FormEvent) => {
    e.preventDefault();
    setNewsletterMsg('');
    try {
      const res = await fetch('/api/newsletter', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: newsletterEmail }),
      });
      if (!res.ok) throw new Error('Please enter a valid email.');
      setNewsletterEmail('');
      setNewsletterMsg('Welcome to our Private Batch Dispatches.');
    } catch {
      setNewsletterMsg('Please enter a valid email address.');
    }
  };

  if (activeView === 'admin') {
    return (
      <Suspense
        fallback={
          <div className="min-h-screen bg-[#F9F6F0] flex items-center justify-center">
            <div className="flex items-center gap-2.5 text-sm font-medium text-[#0B3B2B]">
              <Loader2 className="w-5 h-5 animate-spin" />
              <span>Opening Shopkeeper Studio...</span>
            </div>
          </div>
        }
      >
        <ShopkeeperDashboard
          onBackToStore={() => {
            setActiveView('store');
            fetchStorefront();
          }}
          onCatalogMutated={fetchStorefront}
        />
      </Suspense>
    );
  }

  return (
    <div id="top" className="min-h-screen flex flex-col bg-[#F9F6F0] text-[#141715]">
      <CustomCursorRing />
      <ClickRippleLayer />
      {/* Slim Dismissible Promo Banner (<= 36px) */}
      {!promoDismissed && settings.promoBannerText && (
        <div className="bg-[#0B3B2B] text-[#F9F6F0] px-4 h-9 flex items-center justify-center gap-2 relative text-[11px] sm:text-xs font-medium tracking-wide no-print">
          <span className="truncate max-w-[80vw]">{settings.promoBannerText}</span>
          <button
            type="button"
            aria-label="Dismiss announcement"
            onClick={() => setPromoDismissed(true)}
            className="absolute right-3 p-1 text-[#F9F6F0]/75 hover:text-white cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Strict 3-Zone Top Navigation Bar */}
      <TopBar
        shopName={settings.shopName}
        navLabels={{
          collection: settings.headerNavCollection,
          finder: settings.headerNavFinder,
          gifts: settings.headerNavGifts,
          community: settings.headerNavCommunity,
          admin: settings.headerNavAdmin,
          bag: settings.headerBagLabel,
        }}
        cartCount={cartCount}
        cartPulseKey={cartPulseKey}
        activeView={activeView}
        onNavigateSection={handleNavigateSection}
        onOpenFragranceFinder={() => setShowFinder(true)}
        onOpenShopkeeper={() => setActiveView('admin')}
        onOpenBag={() => setShowBag(true)}
      />

      {/* Section 1: Mobile-First Hero (1 headline, 1 subheading, 1 primary button, 1 real photo) */}
      <section className="relative overflow-hidden bg-[#0B0E0D] bg-arabesque-lattice text-[#F9F6F0] border-b border-[#D4AF63]/20">
        <HeroAmbientBokeh />
        <div className="relative z-10 max-w-7xl mx-auto grid grid-cols-1 lg:grid-cols-12 items-stretch">
          <div className="lg:col-span-6 px-5 sm:px-10 lg:px-12 py-10 sm:py-16 lg:py-20 flex flex-col justify-center">
            <motion.h1
              initial={prefersReducedMotion ? false : { opacity: 0, y: 18 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
              className="font-display text-[clamp(2.25rem,4.5vw,3.75rem)] font-semibold leading-[1.08] tracking-tight text-[#F9F6F0] [text-wrap:balance]"
            >
              {settings.heroHeadline}
            </motion.h1>
            <motion.p
              initial={prefersReducedMotion ? false : { opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5, delay: 0.1, ease: [0.22, 1, 0.36, 1] }}
              className="mt-4 text-base text-[#F9F6F0]/80 max-w-xl leading-relaxed"
            >
              {settings.heroSubheadline}
            </motion.p>
            <motion.div
              initial={prefersReducedMotion ? false : { opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.45, delay: 0.2, ease: [0.22, 1, 0.36, 1] }}
              className="mt-7 flex flex-wrap items-center gap-3"
            >
              <motion.button
                type="button"
                whileTap={prefersReducedMotion ? undefined : { scale: 0.97 }}
                onClick={() => handleNavigateSection('collection')}
                className="min-h-[48px] px-7 text-base font-semibold bg-[#D4AF63] text-[#0B0E0D] rounded-xl hover:bg-[#E2BE73] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Shop Attars
              </motion.button>
            </motion.div>
          </div>

          <div className="lg:col-span-6 relative min-h-[250px] sm:min-h-[340px] lg:min-h-[480px] bg-[#092A20]">
            <img
              src="/src/assets/images/hero_attar_collection_1796980164104.webp"
              srcSet={getResponsiveSrcSet('/src/assets/images/hero_attar_collection_1796980164104.webp')}
              sizes="(max-width: 1024px) 100vw, 50vw"
              alt={`${settings.shopName} attar oil bottles`}
              referrerPolicy="no-referrer"
              fetchPriority="high"
              decoding="async"
              className="w-full h-full object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[#0B0E0D]/60 via-transparent to-transparent lg:bg-gradient-to-r lg:from-[#0B0E0D]/50 lg:via-transparent lg:to-transparent pointer-events-none" />
          </div>
        </div>
      </section>

      {/* Trust Strip directly under hero */}
      <div className="bg-[#FFFFFF] border-b border-[#141715]/10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-3.5 flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-sm font-medium text-[#0B3B2B]">
          <span className="inline-flex items-center gap-1.5">
            <ShieldCheck className="w-4 h-4 shrink-0" />
            <span>Alcohol-free</span>
          </span>
          <span aria-hidden="true" className="text-[#141715]/30">·</span>
          <span>Secure payment</span>
          {settings.freeDeliveryThreshold > 0 && (
            <>
              <span aria-hidden="true" className="text-[#141715]/30">·</span>
              <span>Free shipping above ₹{settings.freeDeliveryThreshold.toLocaleString('en-IN')}</span>
            </>
          )}
        </div>
      </div>

      {/* Best Sellers (4 items; horizontal scroll on mobile) */}
      {bestSellers.length > 0 && (
        <section className="max-w-7xl mx-auto w-full px-4 sm:px-6 lg:px-8 pt-10 pb-4">
          <div className="flex items-end justify-between gap-4 mb-5">
            <div>
              <p className="text-xs font-semibold text-[#7A5A1A]">
                {bestSellerProductIds.length > 0 ? 'Most Ordered' : 'Featured Selection'}
              </p>
              <h2 className="font-display text-3xl sm:text-4xl font-semibold text-[#141715]">
                Best Sellers
              </h2>
            </div>
            <button
              type="button"
              onClick={() => handleNavigateSection('collection')}
              className="min-h-[44px] px-3 text-sm font-semibold text-[#0B3B2B] hover:underline cursor-pointer whitespace-nowrap"
            >
              View all →
            </button>
          </div>
          <div className="flex lg:grid lg:grid-cols-4 gap-4 overflow-x-auto snap-x snap-mandatory no-scrollbar pb-2 -mx-4 px-4 lg:mx-0 lg:px-0">
            {bestSellers.map((prod) => {
              const firstAvail = prod.variants.find((v) => v.stockQuantity > 0) ?? prod.variants[0];
              const imgUrl = prod.images[0]?.url ?? '';
              return (
                <div
                  key={`bs-${prod.id}`}
                  className="snap-start shrink-0 w-[72vw] sm:w-[44vw] lg:w-auto bg-[#FFFFFF] border border-[#141715]/10 rounded-xl overflow-hidden flex flex-col"
                >
                  <button
                    type="button"
                    onClick={() => setQuickViewProduct(prod)}
                    aria-label={`Quick view ${prod.name}`}
                    className="group/bs relative aspect-[4/3] bg-[#F1ECE1] overflow-hidden block w-full cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#0B3B2B]"
                  >
                    {imgUrl && (
                      <img
                        src={imgUrl}
                        srcSet={getResponsiveSrcSet(imgUrl)}
                        sizes="(max-width: 1024px) 72vw, 25vw"
                        alt={prod.name}
                        loading="lazy"
                        decoding="async"
                        className="w-full h-full object-cover transition-transform duration-300 ease-out group-hover/bs:scale-[1.04]"
                      />
                    )}
                    <span className="pointer-events-none absolute bottom-2.5 right-2.5 inline-flex items-center gap-1 rounded-full bg-[#0B0E0D]/75 backdrop-blur-xs text-[#F9F6F0] border border-[#D4AF63]/40 px-2.5 py-1 text-[11px] font-semibold opacity-90 sm:opacity-0 sm:group-hover/bs:opacity-100 sm:group-focus-visible/bs:opacity-100 transition-opacity">
                      <Eye className="w-3 h-3 text-[#D4AF63]" />
                      <span>Quick View</span>
                    </span>
                  </button>
                  <div className="p-4 flex-1 flex flex-col gap-2">
                    <button
                      type="button"
                      onClick={() => handleOpenDetail(prod)}
                      className="text-left cursor-pointer"
                    >
                      <h3 className="font-display text-xl font-semibold text-[#141715] line-clamp-1">
                        {prod.name}
                      </h3>
                      <p className="text-xs text-[#141715]/65 mt-0.5 tabular-nums">
                        {firstAvail ? `${firstAvail.sizeLabel} · ${formatINR(firstAvail.price)}` : prod.fragranceFamily}
                      </p>
                    </button>
                    {firstAvail && (
                      <button
                        type="button"
                        disabled={firstAvail.stockQuantity <= 0}
                        onClick={(e) => handleAddToCart(prod, firstAvail, 1, e.currentTarget)}
                        className="mt-auto min-h-[44px] w-full rounded-lg bg-[#0B3B2B] text-[#F9F6F0] text-sm font-semibold hover:bg-[#07291E] disabled:opacity-40 transition-transform active:scale-95 cursor-pointer"
                      >
                        {firstAvail.stockQuantity > 0 ? 'Add to Bag' : 'Sold out'}
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Shop by Scent Tiles */}
      <section className="max-w-7xl mx-auto w-full px-4 sm:px-6 lg:px-8 pt-10 pb-2">
        <h2 className="font-display text-3xl sm:text-4xl font-semibold text-[#141715] mb-4">
          Shop by Scent
        </h2>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
          {scentTiles.map((tile) => (
            <button
              key={tile.key}
              type="button"
              onClick={(e) => {
                triggerParticleBurst(e.currentTarget, e);
                handleSelectScentTile(tile.filterValue);
              }}
              className="scent-tile-luxury group min-h-[88px] p-4 rounded-xl bg-[#FFFFFF] border border-[#141715]/12 hover:bg-[#FFFDF7] focus-visible:outline-none text-left flex flex-col justify-between cursor-pointer"
            >
              <span className="font-display text-2xl font-semibold text-[#141715] group-hover:text-[#7A5A1A] transition-colors leading-none">
                {tile.label}
              </span>
              <span className="text-xs text-[#141715]/65 mt-2">
                {tile.desc}
                {tile.count > 0 ? ` · ${tile.count}` : ''}
              </span>
            </button>
          ))}
        </div>
      </section>

      {/* Why Al-Hafiz Strip (driven by admin-editable settings, zero hardcoded claims) */}
      {whyPoints.length > 0 && (
        <section className="max-w-7xl mx-auto w-full px-4 sm:px-6 lg:px-8 pt-10">
          <div className="bg-[#FFFFFF] border border-[#141715]/10 rounded-2xl p-5 sm:p-8">
            <h2 className="font-display text-2xl sm:text-3xl font-semibold text-[#141715] mb-5">
              Why {settings.shopName}
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
              {whyPoints.map((pt, idx) => (
                <div key={idx} className="space-y-1.5">
                  {pt.title && (
                    <h3 className="text-base font-semibold text-[#0B3B2B]">{pt.title}</h3>
                  )}
                  {pt.body && (
                    <p className="text-sm sm:text-base text-[#141715]/80 leading-relaxed">
                      {pt.body}
                    </p>
                  )}
                </div>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* Section 2: Attar Collection, Search & Fragrance Filters */}
      <section id="collection" className="max-w-7xl mx-auto w-full px-4 sm:px-6 lg:px-8 py-14 sm:py-16">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 pb-8 border-b border-[#141715]/10">
          <div>
            <p className="text-xs font-medium text-[#8E6923]">Shop by Fragrance</p>
            <h2 className="font-display text-3xl sm:text-4xl font-semibold text-[#141715] mt-1">
              Artisanal Attar Collection
            </h2>
          </div>

          {/* Search, Sort & Utility Controls */}
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative flex-1 sm:flex-initial min-w-[220px]">
              <Search className="w-4 h-4 text-[#141715]/45 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search oud, musk, rose, notes..."
                aria-label="Search attars by name or notes"
                className="w-full pl-9 pr-8 py-2 text-xs rounded-lg border border-[#141715]/15 bg-[#FFFFFF] focus:outline-none focus:border-[#0B3B2B] focus:ring-2 focus:ring-[#0B3B2B]/10 min-h-[40px] transition-shadow"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="Clear search"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-0.5 rounded text-[#141715]/45 hover:text-[#141715] cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <select
              aria-label="Sort products"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
              className="px-3 py-2 text-xs font-medium rounded-lg border border-[#141715]/15 bg-[#FFFFFF] min-h-[40px] cursor-pointer"
            >
              <option value="featured">Sort: Featured</option>
              <option value="price-asc">Price: Low to High</option>
              <option value="price-desc">Price: High to Low</option>
            </select>

            <button
              type="button"
              onClick={() => setWishlistOnly((v) => !v)}
              className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border min-h-[40px] cursor-pointer whitespace-nowrap shrink-0 transition-colors ${
                wishlistOnly
                  ? 'bg-[#B68D40] text-white border-[#B68D40]'
                  : 'bg-[#FFFFFF] text-[#141715] border-[#141715]/15 hover:border-[#0B3B2B]'
              }`}
            >
              <motion.span
                animate={wishlistHeartControls}
                className="inline-flex items-center justify-center will-change-transform"
              >
                <Heart
                  className={`w-3.5 h-3.5 ${
                    wishlistOnly || wishlistIds.length > 0 ? 'fill-current' : ''
                  } ${!wishlistOnly && wishlistIds.length > 0 ? 'text-[#B68D40]' : ''}`}
                />
              </motion.span>
              <span>Saved</span>
              <motion.span
                animate={wishlistBadgeControls}
                className={`inline-flex items-center justify-center min-w-[20px] h-5 px-1.5 rounded-md text-[11px] font-bold tabular-nums will-change-transform transition-colors ${
                  wishlistOnly
                    ? 'bg-white/25 text-white'
                    : wishlistIds.length > 0
                    ? 'bg-[#B68D40] text-white'
                    : 'bg-[#F1ECE1] text-[#141715]/70'
                }`}
              >
                {wishlistIds.length}
              </motion.span>
            </button>

            {compareIds.length > 0 && (
              <button
                type="button"
                onClick={() => setShowCompare(true)}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg bg-[#0B3B2B] text-white min-h-[40px] cursor-pointer whitespace-nowrap shrink-0"
              >
                <Scale className="w-3.5 h-3.5" />
                <span>Compare ({compareIds.length})</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setShowTracker(true)}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-[#141715]/15 bg-[#FFFFFF] hover:border-[#0B3B2B] min-h-[40px] cursor-pointer whitespace-nowrap shrink-0"
            >
              <PackageSearch className="w-3.5 h-3.5 text-[#0B3B2B]" />
              <span>Track Order</span>
            </button>
          </div>
        </div>

        {/* Category Segmented Filter Tabs */}
        <div className="flex flex-wrap items-center justify-between gap-3 py-5">
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar max-w-full">
            {[
              { id: 'all', label: 'All Attars' },
              { id: 'best-sellers', label: 'Best Sellers' },
              { id: 'new-arrivals', label: 'New Arrivals' },
              ...categories.map((c) => ({ id: c.name, label: c.name })),
            ].map((tab) => {
              const isActive = activeFilter === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  aria-pressed={isActive}
                  onClick={(e) => {
                    triggerParticleBurst(e.currentTarget, e);
                    setActiveFilter(tab.id);
                  }}
                  className={`relative px-3.5 py-2 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    isActive
                      ? 'text-[#F9F6F0]'
                      : 'bg-[#F1ECE1] text-[#141715]/75 hover:text-[#141715] hover:bg-[#E7E0D0]'
                  }`}
                >
                  {isActive && (
                    <motion.span
                      layoutId={prefersReducedMotion ? undefined : 'collection-active-tab'}
                      initial={prefersReducedMotion ? false : { opacity: 0 }}
                      animate={{ opacity: 1 }}
                      transition={{
                        opacity: { duration: 0.2, ease: 'easeOut' },
                        layout: { type: 'spring', stiffness: 420, damping: 32, mass: 0.75 },
                      }}
                      className="absolute inset-0 rounded-lg bg-[#0B3B2B] shadow-xs"
                      aria-hidden="true"
                    />
                  )}
                  <span className="relative z-10">{tab.label}</span>
                </button>
              );
            })}
          </div>

          {!loading && !loadError && (
            <div className="flex items-center gap-3 text-xs text-[#141715]/55 tabular-nums whitespace-nowrap shrink-0">
              <motion.span
                key={`${activeFilter}-${filteredProducts.length}`}
                initial={prefersReducedMotion ? false : { opacity: 0, y: 4 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.22, ease: 'easeOut' }}
              >
                {filteredProducts.length}{' '}
                {filteredProducts.length === 1 ? 'attar' : 'attars'}
              </motion.span>
              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={handleResetFilters}
                  className="text-[#0B3B2B] font-semibold hover:underline cursor-pointer"
                >
                  Clear filters
                </button>
              )}
            </div>
          )}
        </div>

        {/* Product Grid */}
        {loading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-7 pt-2">
            {[1, 2, 3, 4, 5, 6].map((n) => (
              <div
                key={n}
                className="rounded-xl overflow-hidden bg-[#FFFFFF] border border-[#141715]/8 animate-pulse"
              >
                <div className="aspect-[4/3] bg-[#EFE9DC]" />
                <div className="p-5 space-y-3">
                  <div className="h-3 w-24 rounded bg-[#EFE9DC]" />
                  <div className="h-6 w-3/4 rounded bg-[#EFE9DC]" />
                  <div className="h-3 w-full rounded bg-[#EFE9DC]" />
                  <div className="flex gap-1.5 pt-2">
                    <div className="h-7 w-12 rounded-md bg-[#EFE9DC]" />
                    <div className="h-7 w-12 rounded-md bg-[#EFE9DC]" />
                    <div className="h-7 w-14 rounded-md bg-[#EFE9DC]" />
                  </div>
                  <div className="pt-3 border-t border-[#141715]/6 flex items-center justify-between">
                    <div className="h-6 w-20 rounded bg-[#EFE9DC]" />
                    <div className="h-9 w-24 rounded-lg bg-[#EFE9DC]" />
                  </div>
                </div>
              </div>
            ))}
          </div>
        ) : loadError ? (
          <div className="bg-[#FFFFFF] border border-[#141715]/12 rounded-xl p-8 text-center space-y-3">
            <p className="text-sm text-[#991B1B]">{loadError}</p>
            <button
              type="button"
              onClick={fetchStorefront}
              className="px-4 py-2 text-xs font-semibold bg-[#0B3B2B] text-white rounded-lg cursor-pointer"
            >
              Retry
            </button>
          </div>
        ) : (
          <AnimatePresence mode="wait">
            <motion.div
              key={activeFilter}
              initial={prefersReducedMotion ? false : { opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={prefersReducedMotion ? undefined : { opacity: 0, y: -6 }}
              transition={{ duration: prefersReducedMotion ? 0 : 0.24, ease: [0.22, 1, 0.36, 1] }}
            >
              {filteredProducts.length === 0 ? (
                <div className="bg-[#FFFFFF] border border-[#141715]/10 rounded-xl p-10 text-center space-y-3">
                  <p className="font-display text-2xl font-semibold text-[#141715]">
                    No attars match. Try Oud or Musk.
                  </p>
                  <div className="flex flex-wrap justify-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => handleSelectScentTile('Oud')}
                      className="btn-secondary text-sm"
                    >
                      Oud
                    </button>
                    <button
                      type="button"
                      onClick={() => handleSelectScentTile('Musk')}
                      className="btn-secondary text-sm"
                    >
                      Musk
                    </button>
                    <button
                      type="button"
                      onClick={handleResetFilters}
                      className="btn-primary text-sm"
                    >
                      Show All
                    </button>
                  </div>
                </div>
              ) : (
                <motion.div
                  layout={!prefersReducedMotion}
                  className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-7 pt-2"
                >
                  <AnimatePresence mode="popLayout">
                    {filteredProducts.map((product) => (
                      <motion.div
                        key={product.id}
                        layout={prefersReducedMotion ? false : 'position'}
                        initial={prefersReducedMotion ? false : { opacity: 0, y: 12, scale: 0.98 }}
                        animate={{ opacity: 1, y: 0, scale: 1 }}
                        exit={prefersReducedMotion ? undefined : { opacity: 0, scale: 0.96 }}
                        transition={{
                          opacity: { duration: 0.22 },
                          layout: { type: 'spring', stiffness: 360, damping: 32 },
                          scale: { duration: 0.22 },
                          y: { duration: 0.24, ease: [0.22, 1, 0.36, 1] },
                        }}
                        className="flex flex-col"
                      >
                        <ProductCard
                          product={product}
                          isWishlisted={wishlistIds.includes(product.id)}
                          isCompared={compareIds.includes(product.id)}
                          testerOptions={testerProductNames}
                          onToggleWishlist={handleToggleWishlist}
                          onToggleCompare={handleToggleCompare}
                          onOpenDetail={handleOpenDetail}
                          onAddToCart={handleAddToCart}
                          onShare={handleShareProduct}
                        />
                      </motion.div>
                    ))}
                  </AnimatePresence>
                </motion.div>
              )}
            </motion.div>
          </AnimatePresence>
        )}
      </section>

      {/* Section 2B: Interactive Perfumer's Layering Guide */}
      <LayeringGuideSection
        products={products}
        onOpenDetail={handleOpenDetail}
        onAddToCart={handleAddToCart}
      />

      {/* Section 3: Gift Coffrets, Craftsmanship & Attributable Collector Reviews */}
      <section
        id="gift-sets"
        className="bg-[#FFFFFF] border-y border-[#141715]/10 py-14 sm:py-16"
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-12">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
            <div className="lg:col-span-6 aspect-[4/3] rounded-2xl overflow-hidden bg-[#F1ECE1] border border-[#141715]/10">
              <img
                src="/src/assets/images/attar_gift_coffret_1796980165510.webp"
                srcSet={getResponsiveSrcSet('/src/assets/images/attar_gift_coffret_1796980165510.webp')}
                sizes="(max-width: 1024px) 100vw, 50vw"
                alt="Royal Emerald Velvet Attar Discovery Coffret"
                referrerPolicy="no-referrer"
                loading="lazy"
                decoding="async"
                className="w-full h-full object-cover"
              />
            </div>

            <div className="lg:col-span-6 space-y-5">
              <p className="text-xs font-medium text-[#8E6923]">
                Velvet Coffrets & Discovery Packs
              </p>
              <h2 className="font-display text-3xl sm:text-4xl font-semibold text-[#141715] leading-tight">
                Curated Gift Sets & Copper-Deg Heritage
              </h2>
              <p className="text-sm text-[#141715]/75 leading-relaxed">
                Every Al-Hafiz Perfume oil is bottled without synthetic alcohol or harsh fixatives. Begin with a 3ml discovery vial or gift our emerald velvet coffret complete with hand-cut crystal flacons and a carved brass applicator wand.
              </p>

              {giftCoffrets.length > 0 && (
                <div className="pt-2 space-y-3">
                  {giftCoffrets.slice(0, 2).map((gift) => {
                    const v = gift.variants[0];
                    return (
                      <div
                        key={gift.id}
                        className="flex flex-wrap items-center justify-between gap-3 p-4 rounded-xl bg-[#F9F6F0] border border-[#141715]/10 hover:border-[#D4AF63]/60 transition-colors"
                      >
                        <div>
                          <div className="font-display text-xl font-semibold text-[#141715]">
                            {gift.name}
                          </div>
                          <div className="text-xs text-[#141715]/60 tabular-nums">
                            {v ? `${v.sizeLabel} · ${formatINR(v.price)}` : ''}
                          </div>
                        </div>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => handleOpenDetail(gift)}
                            className="px-3.5 py-2 text-xs font-medium text-[#141715]/80 border border-[#141715]/15 rounded-lg hover:border-[#0B3B2B] hover:text-[#0B3B2B] transition-colors cursor-pointer"
                          >
                            Details
                          </button>
                          {v && (
                            <button
                              type="button"
                              onClick={(e) => handleAddToCart(gift, v, 1, e.currentTarget)}
                              className="px-4 py-2 text-xs font-semibold bg-[#0B3B2B] text-[#F9F6F0] rounded-lg hover:bg-[#092A20] transition-all active:scale-95 cursor-pointer"
                            >
                              Add Gift Set
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          {/* Real Approved Customer Reviews (up to 3 newest) */}
          <div className="pt-10 border-t border-[#141715]/10">
            <h3 className="font-display text-2xl sm:text-3xl font-semibold text-[#141715] mb-6">
              Customer Reviews
            </h3>
            {latestReviews.length === 0 ? (
              <p className="text-base text-[#141715]/65">
                Verified customer reviews will appear here as orders are reviewed and approved.
              </p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
                {latestReviews.map((rev) => (
                  <div
                    key={rev.id}
                    className="p-5 rounded-xl bg-[#F9F6F0] border border-[#141715]/10 flex flex-col justify-between gap-4"
                  >
                    <div className="space-y-2">
                      <div
                        className="text-[#7A5A1A] text-sm font-semibold"
                        aria-label={`${rev.rating} out of 5 stars`}
                      >
                        {'★'.repeat(rev.rating)}
                      </div>
                      <p className="text-sm sm:text-base text-[#141715]/85 leading-relaxed">
                        “{rev.comment}”
                      </p>
                    </div>
                    <div className="text-xs font-semibold text-[#0B3B2B]">
                      {rev.authorName} · {rev.productName}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Section 4: Fragrance Community, Seasonal Offers & Q&A */}
      <section id="community" className="max-w-7xl mx-auto w-full px-4 sm:px-6 lg:px-8 py-14 sm:py-16">
        <div className="flex flex-wrap items-end justify-between gap-4 mb-8">
          <div>
            <p className="text-xs font-medium text-[#8E6923]">Atelier Majlis</p>
            <h2 className="font-display text-3xl sm:text-4xl font-semibold text-[#141715] mt-1">
              Batch Releases & Fragrance Community
            </h2>
          </div>
          {settings.whatsappNumber.replace(/\D/g, '') && (
            <a
              href={`https://wa.me/${settings.whatsappNumber.replace(/\D/g, '')}?text=${encodeURIComponent(
                'Assalamu Alaikum! Please invite me to the Al-Hafiz Perfume Fragrance Community WhatsApp broadcast.',
              )}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold bg-[#0B3B2B] text-[#F9F6F0] rounded-xl hover:bg-[#092A20]"
            >
              <MessageCircle className="w-4 h-4" />
              <span>Join WhatsApp Community</span>
            </a>
          )}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          <div className="lg:col-span-7 space-y-4">
            {communityPosts.map((post) => (
              <div
                key={post.id}
                className="bg-[#FFFFFF] border border-[#141715]/10 rounded-xl p-5 space-y-2"
              >
                <div className="flex items-center justify-between text-xs text-[#141715]/55">
                  <span>
                    {post.authorName} ·{' '}
                    {post.postType === 'offer'
                      ? 'Festival Offer'
                      : post.postType === 'announcement'
                      ? 'Atelier Announcement'
                      : 'Collector Question'}
                  </span>
                  <span>{new Date(post.createdAt).toLocaleDateString()}</span>
                </div>
                <h3 className="font-display text-xl font-semibold text-[#141715]">
                  {post.title}
                </h3>
                <p className="text-sm text-[#141715]/75 leading-relaxed">{post.body}</p>
                {post.replyText && (
                  <div className="mt-2 pt-2.5 border-t border-[#141715]/8 text-xs text-[#0B3B2B]">
                    <strong>Perfumer Note:</strong> {post.replyText}
                  </div>
                )}
              </div>
            ))}
          </div>

          <form
            onSubmit={handleAskCommunity}
            className="lg:col-span-5 bg-[#FFFFFF] border border-[#141715]/10 rounded-xl p-6 space-y-3.5 h-fit"
          >
            <h3 className="font-display text-2xl font-semibold text-[#141715]">
              Ask Our Master Perfumer
            </h3>
            <p className="text-xs text-[#141715]/65">
              Ask about oud layering, skin longevity, or gifting recommendations.
            </p>
            <input
              type="text"
              required
              value={questionAuthor}
              onChange={(e) => setQuestionAuthor(e.target.value)}
              placeholder="Your Name & City"
              className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-[#141715]/15 bg-[#F9F6F0]"
            />
            <input
              type="text"
              required
              value={questionTitle}
              onChange={(e) => setQuestionTitle(e.target.value)}
              placeholder="Question Title"
              className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-[#141715]/15 bg-[#F9F6F0]"
            />
            <textarea
              rows={3}
              required
              value={questionBody}
              onChange={(e) => setQuestionBody(e.target.value)}
              placeholder="Describe the notes or occasion you are shopping for..."
              className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-[#141715]/15 bg-[#F9F6F0]"
            />
            <button
              type="submit"
              className="w-full py-2.5 text-xs font-semibold bg-[#141715] text-[#F9F6F0] rounded-lg hover:bg-[#0B3B2B] cursor-pointer"
            >
              Post Question
            </button>
            {questionFeedback && (
              <p className="text-xs text-[#0B3B2B] font-medium">{questionFeedback}</p>
            )}
          </form>
        </div>
      </section>

      {/* Footer */}
      <footer className="mt-auto bg-[#0B0E0D] text-[#F9F6F0] border-t border-[#D4AF63]/20 py-12 px-4 sm:px-6 lg:px-8 no-print">
        <div className="max-w-7xl mx-auto grid grid-cols-1 md:grid-cols-12 gap-8 pb-8 border-b border-white/10">
          <div className="md:col-span-5 space-y-3">
            <div className="font-display text-2xl font-semibold text-[#D4AF63]">
              {settings.shopName}
            </div>
            <p className="text-xs text-[#F9F6F0]/70 max-w-sm leading-relaxed">
              {settings.footerDescription?.trim() ||
                [settings.tagline, settings.address].filter(Boolean).join('. ')}
            </p>
            <div className="space-y-1.5 text-sm text-[#F9F6F0]/75">
              {settings.whatsappNumber.replace(/\D/g, '') && (
                <div className="flex items-center gap-2">
                  <MessageCircle className="w-4 h-4 text-[#D4AF63] shrink-0" />
                  <a
                    href={`https://wa.me/${settings.whatsappNumber.replace(/\D/g, '')}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="hover:text-white underline underline-offset-2"
                  >
                    +{settings.whatsappNumber.replace(/\D/g, '')}
                  </a>
                </div>
              )}
              {settings.supportEmail && (
                <div className="flex items-center gap-2">
                  <Mail className="w-4 h-4 text-[#D4AF63] shrink-0" />
                  <a
                    href={`mailto:${settings.supportEmail}`}
                    className="hover:text-white underline underline-offset-2 break-all"
                  >
                    {settings.supportEmail}
                  </a>
                </div>
              )}
              {settings.address && (
                <div className="flex items-start gap-2">
                  <MapPin className="w-4 h-4 text-[#D4AF63] shrink-0 mt-0.5" />
                  <span>{settings.address}</span>
                </div>
              )}
              {settings.businessHours && (
                <div className="flex items-center gap-2">
                  <Clock className="w-4 h-4 text-[#D4AF63] shrink-0" />
                  <span>{settings.businessHours}</span>
                </div>
              )}
            </div>
            {(settings.instagramUrl || settings.facebookUrl || settings.youtubeUrl) && (
              <div className="flex flex-wrap items-center gap-3 pt-1 text-sm">
                {[
                  { label: 'Instagram', url: settings.instagramUrl },
                  { label: 'Facebook', url: settings.facebookUrl },
                  { label: 'YouTube', url: settings.youtubeUrl },
                ]
                  .filter((s) => s.url && /^https?:\/\//i.test(s.url))
                  .map((s) => (
                    <a
                      key={s.label}
                      href={s.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-[#D4AF63] hover:text-[#F1D596] underline underline-offset-2"
                    >
                      {s.label}
                    </a>
                  ))}
              </div>
            )}
          </div>

          <div className="md:col-span-3 space-y-1 text-sm">
            <div className="font-semibold text-[#D4AF63] mb-2">Explore</div>
            <div>
              <a
                href="/about"
                onClick={(e) => {
                  e.preventDefault();
                  handleOpenAbout();
                }}
                className="inline-flex items-center min-h-[36px] text-[#F9F6F0]/80 hover:text-white cursor-pointer"
              >
                About
              </a>
            </div>
            <div>
              <a
                href="/blog"
                onClick={(e) => {
                  e.preventDefault();
                  handleOpenBlog(null);
                }}
                className="inline-flex items-center min-h-[36px] text-[#F9F6F0]/80 hover:text-white cursor-pointer"
              >
                Attar Guides (Blog)
              </a>
            </div>
            <div>
              <button
                type="button"
                onClick={() => setShowTracker(true)}
                className="inline-flex items-center min-h-[36px] text-[#F9F6F0]/80 hover:text-white cursor-pointer"
              >
                Track Order
              </button>
            </div>
            <div>
              <button
                type="button"
                onClick={() => setShowFinder(true)}
                className="inline-flex items-center min-h-[36px] text-[#F9F6F0]/80 hover:text-white cursor-pointer"
              >
                {settings.headerNavFinder?.trim() || 'Fragrance Finder'}
              </button>
            </div>
            <div>
              <button
                type="button"
                onClick={() => setActiveView('admin')}
                className="inline-flex items-center min-h-[36px] text-[#F9F6F0]/80 hover:text-white cursor-pointer"
              >
                Shopkeeper Studio
              </button>
            </div>
            <div className="pt-2 mt-2 border-t border-white/10 space-y-0.5">
              <a
                href="/privacy"
                onClick={(e) => {
                  e.preventDefault();
                  handleOpenPolicy('privacy');
                }}
                className="flex items-center min-h-[36px] text-[#F9F6F0]/75 hover:text-white cursor-pointer"
              >
                Privacy Policy
              </a>
              <a
                href="/refund"
                onClick={(e) => {
                  e.preventDefault();
                  handleOpenPolicy('refund');
                }}
                className="flex items-center min-h-[36px] text-[#F9F6F0]/75 hover:text-white cursor-pointer"
              >
                Refund & Cancellation Policy
              </a>
              <a
                href="/shipping"
                onClick={(e) => {
                  e.preventDefault();
                  handleOpenPolicy('shipping');
                }}
                className="flex items-center min-h-[36px] text-[#F9F6F0]/75 hover:text-white cursor-pointer"
              >
                Shipping Policy
              </a>
              <a
                href="/terms"
                onClick={(e) => {
                  e.preventDefault();
                  handleOpenPolicy('terms');
                }}
                className="flex items-center min-h-[36px] text-[#F9F6F0]/75 hover:text-white cursor-pointer"
              >
                Terms & Conditions
              </a>
            </div>
          </div>

          <form onSubmit={handleNewsletter} className="md:col-span-4 space-y-2.5">
            <div className="text-xs font-semibold text-[#D4AF63]">
              {settings.footerNewsletterTitle?.trim() || 'Private Reserve Batch Alerts'}
            </div>
            <p className="text-xs text-[#F9F6F0]/65">
              {settings.footerNewsletterSubtitle?.trim() ||
                'Receive seasonal Taif rose harvest & aged oud release notes.'}
            </p>
            <div className="flex gap-2">
              <input
                type="email"
                required
                value={newsletterEmail}
                onChange={(e) => setNewsletterEmail(e.target.value)}
                placeholder="you@example.com"
                className="flex-1 px-3 py-2 text-xs rounded-lg bg-white/10 border border-white/15 text-white placeholder:text-white/45 focus:outline-none focus:border-[#D4AF63]"
              />
              <button
                type="submit"
                aria-label="Subscribe to newsletter"
                className="px-3.5 py-2 bg-[#D4AF63] text-[#0B0E0D] rounded-lg font-semibold text-xs hover:bg-[#E2BE73] cursor-pointer"
              >
                <Send className="w-3.5 h-3.5" />
              </button>
            </div>
            {newsletterMsg && <p className="text-xs text-[#D4AF63]">{newsletterMsg}</p>}
          </form>
        </div>

        <div className="max-w-7xl mx-auto pt-6 flex flex-wrap items-center justify-between gap-4 text-xs text-[#F9F6F0]/50">
          <span>
            {settings.footerCopyrightText?.trim() ||
              `© ${new Date().getFullYear()} ${settings.shopName}. All rights reserved.`}
          </span>
          <span>
            {settings.footerBottomText?.trim() ||
              'Pure Alcohol-Free Attars · Razorpay & UPI Online Checkout'}
          </span>
        </div>
      </footer>

      {/* Cart Feedback Toast */}
      {cartFeedback && (
        <div
          role="status"
          aria-live="polite"
          className={`toast-enter fixed z-50 bg-[#0B3B2B] text-[#F9F6F0] border border-[#D4AF63]/30 px-4 py-2.5 rounded-xl text-xs font-semibold shadow-xl flex items-center gap-3 no-print ${
            showConcierge
              ? 'top-20 right-4 sm:top-auto sm:bottom-20 sm:right-[410px]'
              : comparedProducts.length > 0 &&
                !showCompare &&
                !showBag &&
                !selectedProduct &&
                !quickViewProduct
              ? 'bottom-[144px] sm:bottom-20 right-4 sm:right-5'
              : 'bottom-20 right-5'
          }`}
        >
          <span>{cartFeedback}</span>
          <button
            type="button"
            onClick={() => setShowBag(true)}
            className="underline text-[#D4AF63] hover:text-[#F1D596] cursor-pointer whitespace-nowrap"
          >
            View Bag
          </button>
        </div>
      )}

      {/* Floating Quick-Compare Bar */}
      <AnimatePresence>
        {comparedProducts.length > 0 &&
          !showCompare &&
          !showBag &&
          !showConcierge &&
          !selectedProduct &&
          !quickViewProduct && (
            <motion.aside
              aria-label="Fragrance comparison bar"
              initial={prefersReducedMotion ? false : { opacity: 0, y: 20, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={prefersReducedMotion ? undefined : { opacity: 0, y: 16, scale: 0.98 }}
              transition={{ type: 'spring', stiffness: 400, damping: 32 }}
              className="fixed bottom-[76px] left-4 right-4 sm:bottom-5 sm:left-5 sm:right-auto z-40 sm:max-w-[min(560px,calc(100vw-240px))] bg-[#0B0E0D]/95 backdrop-blur-md text-[#F9F6F0] border border-[#D4AF63]/45 rounded-2xl shadow-2xl px-3.5 py-2.5 flex items-center justify-between gap-3 no-print"
            >
              <div className="flex items-center gap-2.5 min-w-0 overflow-x-auto no-scrollbar">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-[#D4AF63] whitespace-nowrap shrink-0 tabular-nums">
                  <Scale className="w-4 h-4 shrink-0" />
                  <span className="hidden xs:inline sm:inline">Compare</span>
                  <span>({comparedProducts.length}/3)</span>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  {comparedProducts.map((prod) => (
                    <div
                      key={`cmp-bar-${prod.id}`}
                      className="flex items-center gap-1.5 bg-white/10 border border-white/15 rounded-lg pl-1 pr-1.5 py-1 shrink-0"
                    >
                      {prod.images[0]?.url ? (
                        <img
                          src={prod.images[0].url}
                          alt={prod.name}
                          referrerPolicy="no-referrer"
                          className="w-7 h-7 rounded object-cover bg-[#092A20] shrink-0"
                        />
                      ) : (
                        <div className="w-7 h-7 rounded bg-[#0B3B2B] text-[#D4AF63] text-[10px] font-bold flex items-center justify-center shrink-0">
                          {prod.name.slice(0, 1)}
                        </div>
                      )}
                      <span className="hidden md:inline text-[11px] font-medium max-w-[88px] truncate text-[#F9F6F0]">
                        {prod.name}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          setCompareIds((prev) => prev.filter((id) => id !== prod.id))
                        }
                        aria-label={`Remove ${prod.name} from comparison`}
                        className="w-6 h-6 rounded flex items-center justify-center text-[#F9F6F0]/70 hover:text-white hover:bg-white/15 cursor-pointer shrink-0"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                  {comparedProducts.length === 1 && (
                    <span className="hidden sm:inline-flex items-center px-2 py-1 text-[11px] text-[#F9F6F0]/55 border border-dashed border-white/20 rounded-lg whitespace-nowrap">
                      + Pick 1–2 more
                    </span>
                  )}
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setCompareIds([])}
                  className="text-[11px] font-medium text-[#F9F6F0]/70 hover:text-white underline underline-offset-2 cursor-pointer px-1"
                >
                  Clear
                </button>
                <button
                  type="button"
                  onClick={() => setShowCompare(true)}
                  className="min-h-[38px] px-3.5 text-xs font-semibold rounded-lg bg-[#D4AF63] text-[#0B0E0D] hover:bg-[#E2BE73] transition-colors whitespace-nowrap cursor-pointer"
                >
                  Compare Now
                </button>
              </div>
            </motion.aside>
          )}
      </AnimatePresence>

      {/* Floating Concierge & WhatsApp Buttons */}
      <div className="fixed bottom-5 right-4 sm:right-5 z-40 flex items-center gap-2 no-print">
        <button
          type="button"
          onClick={() => {
            setHasOpenedConcierge(true);
            setShowConcierge((prev) => !prev);
          }}
          aria-expanded={showConcierge}
          aria-label="Open Help Chat"
          className="inline-flex items-center gap-2 px-3.5 sm:px-4 h-11 rounded-full bg-[#0B0E0D] text-[#F9F6F0] border border-[#D4AF63]/55 shadow-lg hover:bg-[#19211E] hover:scale-[1.03] transition-all text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0"
        >
          <Sparkles className="w-4 h-4 text-[#D4AF63]" />
          <span>Help Chat</span>
        </button>
        {settings.whatsappNumber.replace(/\D/g, '') && (
          <a
            href={`https://wa.me/${settings.whatsappNumber.replace(/\D/g, '')}?text=${encodeURIComponent(
              `Assalamu Alaikum ${settings.shopName}, I would like fragrance advice or help with an order.`,
            )}`}
            target="_blank"
            rel="noopener noreferrer"
            aria-label="Chat on WhatsApp"
            className="inline-flex items-center justify-center gap-2 px-3.5 sm:px-4 h-11 rounded-full bg-[#0B3B2B] text-[#F9F6F0] border border-[#D4AF63]/40 shadow-lg hover:bg-[#092A20] hover:scale-[1.03] transition-all text-xs font-semibold whitespace-nowrap shrink-0"
          >
            <MessageCircle className="w-4 h-4 text-[#D4AF63]" />
            <span className="hidden sm:inline">WhatsApp</span>
          </a>
        )}
      </div>

      {/* Offline Attar Concierge Chat Panel (lazy-loaded on first open, kept mounted to preserve history) */}
      {hasOpenedConcierge && (
        <Suspense fallback={null}>
          <AttarConciergeChat
            products={products}
            faqs={faqs}
            settings={settings}
            isOpen={showConcierge}
            onClose={() => setShowConcierge(false)}
            onAddToCart={handleAddToCart}
            onOpenDetail={(p, size) => {
              setShowConcierge(false);
              handleOpenDetail(p);
              if (size) setInitialDetailSize(size);
            }}
          />
        </Suspense>
      )}

      {/* Lazy-Loaded Modals & Drawers */}
      <Suspense fallback={<ModalFallback />}>
        {selectedProduct && (
          <ProductDetailModal
            product={selectedProduct}
            allProducts={products}
            whatsappNumber={settings.whatsappNumber}
            deliverySettings={settings}
            initialSize={initialDetailSize}
            onClose={handleCloseDetail}
            onAddToCart={handleAddToCart}
            onSelectRelated={(p) => {
              handleOpenDetail(p);
            }}
            onOpenShare={handleShareProduct}
            onReviewSubmitted={fetchStorefront}
          />
        )}

        {quickViewProduct && (
          <QuickViewModal
            product={quickViewProduct}
            onClose={() => setQuickViewProduct(null)}
            onAddToCart={handleAddToCart}
            onOpenFullDetail={(p, size) => {
              handleOpenDetail(p);
              if (size) setInitialDetailSize(size);
            }}
          />
        )}

        {shareTarget && (
          <ProductShareModal
            product={shareTarget.product}
            initialVariant={shareTarget.variant}
            shopName={settings.shopName}
            whatsappNumber={settings.whatsappNumber}
            onClose={() => setShareTarget(null)}
          />
        )}

        {showFinder && (
          <FragranceFinderModal
            products={products}
            onClose={() => setShowFinder(false)}
            onAddToCart={handleAddToCart}
            onOpenDetail={handleOpenDetail}
          />
        )}

        {showCompare && (
          <CompareModal
            products={comparedProducts}
            onClose={() => setShowCompare(false)}
            onRemove={(id) => setCompareIds((prev) => prev.filter((i) => i !== id))}
            onAddToCart={handleAddToCart}
          />
        )}

        {showTracker && <OrderTrackerModal onClose={() => setShowTracker(false)} />}

        <AnimatePresence>
          {showBag && (
            <CartCheckoutDrawer
              key="cart-checkout-drawer"
              items={cart}
              settings={settings}
              razorpayConfigured={razorpayConfigured}
              onClose={() => setShowBag(false)}
              onUpdateQty={(variantId, qty) => {
                if (qty <= 0) {
                  setCart((prev) => prev.filter((i) => i.variantId !== variantId));
                } else {
                  setCart((prev) =>
                    prev.map((i) => (i.variantId === variantId ? { ...i, quantity: qty } : i)),
                  );
                }
              }}
              onRemoveItem={(variantId) =>
                setCart((prev) => prev.filter((i) => i.variantId !== variantId))
              }
              onOrderCompleted={() => {
                setCart([]);
                fetchStorefront();
              }}
            />
          )}
        </AnimatePresence>

        {activePolicy && (
          <PolicyModal
            policy={activePolicy}
            settings={settings}
            onSelectPolicy={handleOpenPolicy}
            onClose={handleClosePolicy}
          />
        )}

        {showAbout && (
          <AboutPageModal
            settings={settings}
            onClose={handleCloseAbout}
            onShopNow={() => {
              handleCloseAbout();
              handleNavigateSection('collection');
            }}
          />
        )}

        {showBlog && (
          <BlogView
            activeSlug={activeBlogSlug}
            shopName={settings.shopName}
            onSelectPost={(slug) => handleOpenBlog(slug)}
            onClose={handleCloseBlog}
            onShopNow={() => {
              handleCloseBlog();
              handleNavigateSection('collection');
            }}
          />
        )}
      </Suspense>
    </div>
  );
}
