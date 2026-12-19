import { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Compass,
  Copy,
  Heart,
  Loader2,
  MessageCircle,
  PackageSearch,
  Scale,
  Search,
  Send,
  Sparkles,
  X,
} from 'lucide-react';
import { ProductCard } from './components/ProductCard';
import { TopBar } from './components/TopBar';
import { formatINR, getResponsiveSrcSet } from './lib/imageUtils';
import type {
  CartItem,
  CategoryDTO,
  CommunityPostDTO,
  ConciergeFaqDTO,
  CouponDTO,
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
const ProductShareModal = lazy(() =>
  import('./components/ProductShareModal').then((m) => ({ default: m.ProductShareModal })),
);
const ShopkeeperDashboard = lazy(() =>
  import('./components/ShopkeeperDashboard').then((m) => ({ default: m.ShopkeeperDashboard })),
);
const PolicyModal = lazy(() =>
  import('./components/PolicyModal').then((m) => ({ default: m.PolicyModal })),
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
    standardDeliveryCharge: 80,
    headerNavCollection: 'Collection',
    headerNavFinder: 'Fragrance Finder',
    headerNavGifts: 'Gift Sets',
    headerNavCommunity: 'Community',
    headerNavAdmin: 'Shopkeeper',
    headerBagLabel: 'Bag',
    heroEyebrow: 'Mumbai · Surat · Kannauj Heritage Craft',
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
  const [coupons, setCoupons] = useState<CouponDTO[]>([]);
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
  const [showConcierge, setShowConcierge] = useState(false);
  const [hasOpenedConcierge, setHasOpenedConcierge] = useState(false);
  const [cartFeedback, setCartFeedback] = useState('');
  const [cartPulseKey, setCartPulseKey] = useState(0);
  const [promoCopied, setPromoCopied] = useState(false);
  const toastTimerRef = useRef<number | null>(null);
  const promoTimerRef = useRef<number | null>(null);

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

  useEffect(() => {
    try {
      localStorage.setItem(WISHLIST_STORAGE_KEY, JSON.stringify(wishlistIds));
    } catch {
      // ignore storage quota
    }
  }, [wishlistIds]);

  const fetchStorefront = useCallback(async () => {
    try {
      setLoadError('');
      const res = await fetch('/api/storefront');
      if (!res.ok) throw new Error('Unable to load storefront catalog.');
      const data = await res.json();
      if (data.settings) setSettings(data.settings);
      setCategories(data.categories || []);
      setProducts(data.products || []);
      setCoupons(data.coupons || []);
      setFaqs(data.faqs || []);
      setCommunityPosts(data.communityPosts || []);
      setRazorpayConfigured(Boolean(data.razorpayConfigured));

      // Deep-link support for /product/:slug, ?product=slug&size=6ml, /privacy|/refund|/shipping|/terms, or ?track=ORDER_CODE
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
        return;
      }
      setSelectedProduct(null);
      setActivePolicy(null);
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
      if (promoTimerRef.current) window.clearTimeout(promoTimerRef.current);
    };
  }, []);

  const promoCode = useMemo(() => {
    const match = settings.promoBannerText?.match(/\b([A-Z]{4,}[0-9]{1,3})\b/);
    return match ? match[1] : null;
  }, [settings.promoBannerText]);

  const handleCopyPromo = async () => {
    if (!promoCode) return;
    try {
      await navigator.clipboard.writeText(promoCode);
      setPromoCopied(true);
      if (promoTimerRef.current) window.clearTimeout(promoTimerRef.current);
      promoTimerRef.current = window.setTimeout(() => setPromoCopied(false), 1800);
    } catch {
      // ignore clipboard failures in restricted frames
    }
  };

  const handleAddToCart = useCallback(
    (product: ProductDTO, variant: ProductVariantDTO, qty: number) => {
      setCart((prev) => {
        const existing = prev.find((i) => i.variantId === variant.id);
        if (existing) {
          return prev.map((i) =>
            i.variantId === variant.id
              ? { ...i, quantity: Math.min(variant.stockQuantity, i.quantity + qty) }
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
          },
        ];
      });
      setCartPulseKey((k) => k + 1);
      setCartFeedback(`Added ${product.name} (${variant.sizeLabel}) to bag`);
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
      {/* Slim Dismissible Promo Banner (<= 36px) */}
      {!promoDismissed && settings.promoBannerText && (
        <div className="bg-[#0B3B2B] text-[#F9F6F0] px-4 h-9 flex items-center justify-center gap-2 relative text-[11px] sm:text-xs font-medium tracking-wide no-print">
          <span className="truncate max-w-[70vw]">{settings.promoBannerText}</span>
          {promoCode && (
            <button
              type="button"
              onClick={handleCopyPromo}
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#D4AF63]/20 hover:bg-[#D4AF63]/35 text-[#F1D596] text-[10px] font-semibold tracking-wider transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              aria-label={`Copy coupon code ${promoCode}`}
            >
              {promoCopied ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
              <span>{promoCopied ? 'Copied' : `Copy ${promoCode}`}</span>
            </button>
          )}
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

      {/* Section 1: Luxury Obsidian & Emerald Editorial Hero */}
      <section className="bg-[#0B0E0D] bg-arabesque-lattice text-[#F9F6F0] border-b border-[#D4AF63]/20">
        <div className="max-w-7xl mx-auto grid grid-cols-1 lg:grid-cols-12 items-stretch">
          <div className="lg:col-span-6 px-6 sm:px-10 lg:px-12 py-12 sm:py-16 lg:py-20 flex flex-col justify-center">
            {settings.heroEyebrow && (
              <p className="text-xs tracking-wide text-[#D4AF63] font-medium mb-3">
                {settings.heroEyebrow}
              </p>
            )}
            <h1 className="font-display text-[clamp(2.25rem,4vw,3.75rem)] font-semibold leading-[1.08] tracking-tight text-[#F9F6F0] [text-wrap:balance]">
              {settings.heroHeadline}
            </h1>
            <p className="mt-5 text-sm sm:text-base text-[#F9F6F0]/75 max-w-xl leading-relaxed tracking-[0.01em]">
              {settings.heroSubheadline}
            </p>

            <div className="mt-8 flex flex-wrap items-center gap-4">
              <button
                type="button"
                onClick={() => handleNavigateSection('collection')}
                className="px-6 py-3.5 text-sm font-semibold bg-[#D4AF63] text-[#0B0E0D] rounded-xl hover:bg-[#E2BE73] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {settings.heroCtaText?.trim() || 'Explore Collection'}
              </button>
              <button
                type="button"
                onClick={() => setShowFinder(true)}
                className="inline-flex items-center gap-2 px-5 py-3.5 text-sm font-medium text-[#F9F6F0] border border-[#F9F6F0]/25 rounded-xl hover:border-[#D4AF63] hover:text-[#D4AF63] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Compass className="w-4 h-4" />
                <span>{settings.heroSecondaryCtaText?.trim() || 'Fragrance Finder'}</span>
              </button>
            </div>

            {settings.heroHighlights && (
              <div className="mt-8 pt-6 border-t border-white/10 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-[#F9F6F0]/65">
                {settings.heroHighlights
                  .split('·')
                  .map((s) => s.trim())
                  .filter(Boolean)
                  .map((item, idx, arr) => (
                    <span key={item} className="inline-flex items-center gap-4">
                      <span>{item}</span>
                      {idx < arr.length - 1 && <span aria-hidden="true">·</span>}
                    </span>
                  ))}
              </div>
            )}
          </div>

          <div className="lg:col-span-6 relative min-h-[280px] lg:min-h-[520px] bg-[#092A20]">
            <img
              src="/src/assets/images/hero_attar_collection_1796980164104.webp"
              srcSet={getResponsiveSrcSet('/src/assets/images/hero_attar_collection_1796980164104.webp')}
              sizes="(max-width: 1024px) 100vw, 50vw"
              alt="Al-Hafiz Perfume artisanal Arabic attar flacons with saffron and agarwood"
              referrerPolicy="no-referrer"
              fetchPriority="high"
              decoding="async"
              className="w-full h-full object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[#0B0E0D]/70 via-transparent to-transparent lg:bg-gradient-to-r lg:from-[#0B0E0D]/55 lg:via-transparent lg:to-transparent pointer-events-none" />
          </div>
        </div>
      </section>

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
              className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border min-h-[40px] cursor-pointer whitespace-nowrap shrink-0 ${
                wishlistOnly
                  ? 'bg-[#B68D40] text-white border-[#B68D40]'
                  : 'bg-[#FFFFFF] text-[#141715] border-[#141715]/15 hover:border-[#0B3B2B]'
              }`}
            >
              <Heart className={`w-3.5 h-3.5 ${wishlistOnly ? 'fill-current' : ''}`} />
              <span>Saved ({wishlistIds.length})</span>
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
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveFilter(tab.id)}
                className={`px-3.5 py-2 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  activeFilter === tab.id
                    ? 'bg-[#0B3B2B] text-[#F9F6F0] shadow-xs'
                    : 'bg-[#F1ECE1] text-[#141715]/75 hover:text-[#141715] hover:bg-[#E7E0D0]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {!loading && !loadError && (
            <div className="flex items-center gap-3 text-xs text-[#141715]/55 tabular-nums whitespace-nowrap shrink-0">
              <span>
                {filteredProducts.length}{' '}
                {filteredProducts.length === 1 ? 'attar' : 'attars'}
              </span>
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
        ) : filteredProducts.length === 0 ? (
          <div className="bg-[#FFFFFF] border border-[#141715]/10 rounded-xl p-12 text-center space-y-3">
            <p className="font-display text-2xl font-semibold text-[#141715]">
              No matching attars found
            </p>
            <p className="text-xs text-[#141715]/60">
              Try clearing your search or switching fragrance families.
            </p>
            <button
              type="button"
              onClick={handleResetFilters}
              className="px-4 py-2 text-xs font-semibold bg-[#0B3B2B] text-white rounded-lg hover:bg-[#092A20] transition-colors cursor-pointer"
            >
              Reset Filters
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-7 pt-2">
            {filteredProducts.map((product) => (
              <ProductCard
                key={product.id}
                product={product}
                isWishlisted={wishlistIds.includes(product.id)}
                isCompared={compareIds.includes(product.id)}
                onToggleWishlist={handleToggleWishlist}
                onToggleCompare={handleToggleCompare}
                onOpenDetail={handleOpenDetail}
                onAddToCart={handleAddToCart}
                onShare={handleShareProduct}
              />
            ))}
          </div>
        )}
      </section>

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
                              onClick={() => handleAddToCart(gift, v, 1)}
                              className="px-4 py-2 text-xs font-semibold bg-[#0B3B2B] text-[#F9F6F0] rounded-lg hover:bg-[#092A20] transition-colors cursor-pointer"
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

          {/* Attributable Collector Impressions */}
          <div className="pt-10 border-t border-[#141715]/10">
            <h3 className="font-display text-2xl font-semibold text-[#141715] mb-6">
              From Our Collectors Across India
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {[
                {
                  quote:
                    'Switched from alcohol sprays to Al-Shams Royal Cambodian Oud—one drop before morning prayers still lingers softly at midnight.',
                  author: 'Tariq Mansoor, Textile Exporter, Ahmedabad',
                },
                {
                  quote:
                    'Ordered the Royal Emerald Coffret for my brother’s Nikah without creating an account. Arrived in 48 hours sealed in velvet.',
                  author: 'Farhana Merchant, Interior Architect, Mumbai',
                },
                {
                  quote:
                    'Ward Al-Taif Imperial Rose captures genuine copper-distilled Damask petals. Clean, luminous, and remarkably soothing.',
                  author: 'Zayd Qureshi, Collector, Hyderabad',
                },
              ].map((t, i) => (
                <div
                  key={i}
                  className="p-5 rounded-xl bg-[#F9F6F0] border border-[#141715]/10 flex flex-col justify-between gap-4"
                >
                  <p className="text-sm text-[#141715]/80 leading-relaxed">“{t.quote}”</p>
                  <div className="text-xs font-semibold text-[#0B3B2B]">{t.author}</div>
                </div>
              ))}
            </div>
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
            <div className="space-y-1 text-xs text-[#F9F6F0]/65">
              {settings.supportEmail && (
                <div>
                  Email:{' '}
                  <a href={`mailto:${settings.supportEmail}`} className="hover:text-white underline underline-offset-2">
                    {settings.supportEmail}
                  </a>
                </div>
              )}
              {settings.phoneDisplay && <div>Phone: {settings.phoneDisplay}</div>}
              {settings.businessHours && <div>Hours: {settings.businessHours}</div>}
            </div>
            {(settings.instagramUrl || settings.facebookUrl || settings.youtubeUrl) && (
              <div className="flex flex-wrap items-center gap-3 pt-1 text-xs">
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

          <div className="md:col-span-3 space-y-2 text-xs">
            <div className="font-semibold text-[#D4AF63] mb-2">Storefront</div>
            <div>
              <button
                type="button"
                onClick={() => setShowFinder(true)}
                className="text-[#F9F6F0]/75 hover:text-white cursor-pointer"
              >
                {settings.headerNavFinder?.trim() || 'Fragrance Finder'}
              </button>
            </div>
            <div>
              <button
                type="button"
                onClick={() => setShowTracker(true)}
                className="text-[#F9F6F0]/75 hover:text-white cursor-pointer"
              >
                Track Guest Order
              </button>
            </div>
            <div>
              <button
                type="button"
                onClick={() => setActiveView('admin')}
                className="text-[#F9F6F0]/75 hover:text-white cursor-pointer"
              >
                Shopkeeper Studio Login
              </button>
            </div>
            <div className="pt-2 border-t border-white/10 space-y-1.5">
              <a
                href="/shipping"
                onClick={(e) => {
                  e.preventDefault();
                  handleOpenPolicy('shipping');
                }}
                className="block text-[#F9F6F0]/65 hover:text-white cursor-pointer"
              >
                Shipping & Delivery Policy
              </a>
              <a
                href="/refund"
                onClick={(e) => {
                  e.preventDefault();
                  handleOpenPolicy('refund');
                }}
                className="block text-[#F9F6F0]/65 hover:text-white cursor-pointer"
              >
                Refund & Cancellation Policy
              </a>
              <a
                href="/privacy"
                onClick={(e) => {
                  e.preventDefault();
                  handleOpenPolicy('privacy');
                }}
                className="block text-[#F9F6F0]/65 hover:text-white cursor-pointer"
              >
                Privacy Policy
              </a>
              <a
                href="/terms"
                onClick={(e) => {
                  e.preventDefault();
                  handleOpenPolicy('terms');
                }}
                className="block text-[#F9F6F0]/65 hover:text-white cursor-pointer"
              >
                Terms of Service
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
            showConcierge ? 'top-20 right-4 sm:top-auto sm:bottom-20 sm:right-[410px]' : 'bottom-20 right-5'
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

      {/* Floating Concierge & WhatsApp Buttons */}
      <div className="fixed bottom-5 right-4 sm:right-5 z-40 flex items-center gap-2 no-print">
        <button
          type="button"
          onClick={() => {
            setHasOpenedConcierge(true);
            setShowConcierge((prev) => !prev);
          }}
          aria-expanded={showConcierge}
          aria-label="Open Attar Concierge chat"
          className="inline-flex items-center gap-2 px-3.5 sm:px-4 h-11 rounded-full bg-[#0B0E0D] text-[#F9F6F0] border border-[#D4AF63]/55 shadow-lg hover:bg-[#19211E] hover:scale-[1.03] transition-all text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0"
        >
          <Sparkles className="w-4 h-4 text-[#D4AF63]" />
          <span>Ask Concierge</span>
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
            coupons={coupons}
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

        {showBag && (
          <CartCheckoutDrawer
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

        {activePolicy && (
          <PolicyModal
            policy={activePolicy}
            settings={settings}
            onSelectPolicy={handleOpenPolicy}
            onClose={handleClosePolicy}
          />
        )}
      </Suspense>
    </div>
  );
}
