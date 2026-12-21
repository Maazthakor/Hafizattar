import { memo, useEffect, useRef, useState } from 'react';
import { Check, Droplets, Heart, Plus, Scale, Share2 } from 'lucide-react';
import { formatINR, getResponsiveSrcSet } from '../lib/imageUtils';
import { triggerParticleBurst } from '../lib/particleBurst';
import type { ProductDTO, ProductVariantDTO } from '../types/store';
import { ScentPerformanceBar } from './ScentPerformanceBar';

interface ProductCardProps {
  product: ProductDTO;
  isWishlisted: boolean;
  isCompared: boolean;
  testerOptions?: string[];
  onToggleWishlist: (productId: number) => void;
  onToggleCompare: (productId: number) => void;
  onOpenDetail: (product: ProductDTO) => void;
  onAddToCart: (
    product: ProductDTO,
    variant: ProductVariantDTO,
    qty: number,
    sourceEl?: HTMLElement | null,
    testerVial?: string,
  ) => void;
  onShare: (product: ProductDTO, variant?: ProductVariantDTO) => void;
}

export const ProductCard = memo(function ProductCard({
  product,
  isWishlisted,
  isCompared,
  testerOptions = [],
  onToggleWishlist,
  onToggleCompare,
  onOpenDetail,
  onAddToCart,
  onShare,
}: ProductCardProps) {
  const [selectedVariantId, setSelectedVariantId] = useState<number>(
    product.variants[0]?.id ?? 0,
  );
  const [selectedTester, setSelectedTester] = useState<string>('');
  const [imgError, setImgError] = useState(false);
  const [justAdded, setJustAdded] = useState(false);
  const lastBadgeBurstRef = useRef(0);

  const handleBadgeHoverBurst = (el: HTMLElement, e: React.MouseEvent<HTMLButtonElement>) => {
    const now = Date.now();
    if (now - lastBadgeBurstRef.current < 450) return;
    lastBadgeBurstRef.current = now;
    triggerParticleBurst(el, e);
  };

  const availableTesters = testerOptions.filter(
    (name) => name.trim() && name.toLowerCase() !== product.name.toLowerCase(),
  );

  useEffect(() => {
    if (!product.variants.some((v) => v.id === selectedVariantId)) {
      setSelectedVariantId(product.variants[0]?.id ?? 0);
    }
  }, [product.variants, selectedVariantId]);

  const selectedVariant =
    product.variants.find((v) => v.id === selectedVariantId) ?? product.variants[0];
  const primaryImage = product.images[0]?.url ?? '';
  const totalStock = product.variants.reduce((acc, v) => acc + v.stockQuantity, 0);
  const discountPct =
    selectedVariant?.compareAtPrice && selectedVariant.compareAtPrice > selectedVariant.price
      ? Math.round(
          ((selectedVariant.compareAtPrice - selectedVariant.price) /
            selectedVariant.compareAtPrice) *
            100,
        )
      : 0;

  const handleQuickAdd = (sourceEl?: HTMLElement | null) => {
    if (!selectedVariant || selectedVariant.stockQuantity <= 0 || totalStock <= 0) return;
    onAddToCart(product, selectedVariant, 1, sourceEl, selectedTester || undefined);
    setJustAdded(true);
    window.setTimeout(() => setJustAdded(false), 1200);
  };

  return (
    <article className="group product-card-luxury h-full bg-[#FFFFFF] border border-[#141715]/10 rounded-xl overflow-hidden flex flex-col">
      {/* 4:3 Product Photography */}
      <div className="relative aspect-[4/3] bg-[#F1ECE1] overflow-hidden">
        <button
          type="button"
          onClick={() => onOpenDetail(product)}
          aria-label={`View details for ${product.name}`}
          className="w-full h-full block text-left cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#0B3B2B]"
        >
          {!imgError && primaryImage ? (
            <img
              src={primaryImage}
              srcSet={getResponsiveSrcSet(primaryImage)}
              sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw"
              alt={product.name}
              loading="lazy"
              decoding="async"
              referrerPolicy="no-referrer"
              onError={() => setImgError(true)}
              className="w-full h-full object-cover transition-transform duration-300 ease-out group-hover:scale-[1.04]"
            />
          ) : (
            <div className="w-full h-full flex flex-col items-center justify-center bg-gradient-to-br from-[#0B3B2B] to-[#141715] text-[#D4AF63] p-6 text-center">
              <span className="font-display text-2xl font-semibold">{product.name}</span>
              <span className="text-xs text-[#F9F6F0]/70 mt-1">{product.fragranceFamily}</span>
            </div>
          )}
        </button>

        {/* Fragrance Family Badge */}
        {product.fragranceFamily && (
          <button
            type="button"
            aria-label={`${product.fragranceFamily} fragrance family`}
            onMouseEnter={(e) => handleBadgeHoverBurst(e.currentTarget, e)}
            onClick={(e) => {
              e.stopPropagation();
              lastBadgeBurstRef.current = Date.now();
              triggerParticleBurst(e.currentTarget, e);
            }}
            className="fragrance-family-badge absolute bottom-2.5 left-2.5 z-10 inline-flex items-center gap-1.5 rounded-full border bg-[#F9F6F0]/92 backdrop-blur-sm px-2.5 py-1 text-[11px] font-semibold tracking-wide text-[#141715] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D4AF63]"
          >
            <span
              className="fragrance-family-badge-dot h-1.5 w-1.5 rounded-full shrink-0"
              aria-hidden="true"
            />
            <span>{product.fragranceFamily}</span>
          </button>
        )}

        {/* Quiet Frosted Corner Actions */}
        <div className="absolute top-2.5 right-2.5 flex items-center gap-1.5">
          <button
            type="button"
            aria-label={`Share ${product.name}`}
            onClick={() => onShare(product, selectedVariant)}
            title="Share Attar Flacon"
            className="w-11 h-11 rounded-lg flex items-center justify-center border backdrop-blur-sm transition-colors cursor-pointer bg-[#F9F6F0]/92 text-[#141715]/85 border-[#141715]/10 hover:bg-[#FFFFFF] hover:text-[#0B3B2B] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0B3B2B]"
          >
            <Share2 className="w-4 h-4" />
          </button>
          <button
            type="button"
            aria-label={isCompared ? 'Remove from scent comparison' : 'Compare fragrance'}
            onClick={() => onToggleCompare(product.id)}
            title={isCompared ? 'Remove from Comparison' : 'Compare Attar'}
            className={`w-11 h-11 rounded-lg flex items-center justify-center border backdrop-blur-sm transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0B3B2B] ${
              isCompared
                ? 'bg-[#0B3B2B] text-[#F9F6F0] border-[#0B3B2B]'
                : 'bg-[#F9F6F0]/92 text-[#141715]/85 border-[#141715]/10 hover:bg-[#FFFFFF]'
            }`}
          >
            <Scale className="w-4 h-4" />
          </button>
          <button
            type="button"
            aria-label={isWishlisted ? 'Remove from wishlist' : 'Save to wishlist'}
            onClick={() => onToggleWishlist(product.id)}
            title={isWishlisted ? 'Saved to Wishlist' : 'Save to Wishlist'}
            className={`w-11 h-11 rounded-lg flex items-center justify-center border backdrop-blur-sm transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0B3B2B] ${
              isWishlisted
                ? 'bg-[#B68D40] text-[#FFFFFF] border-[#B68D40]'
                : 'bg-[#F9F6F0]/92 text-[#141715]/85 border-[#141715]/10 hover:bg-[#FFFFFF]'
            }`}
          >
            <Heart className={`w-4 h-4 ${isWishlisted ? 'fill-current' : ''}`} />
          </button>
        </div>
      </div>

      {/* Product Details */}
      <div className="p-4 sm:p-5 flex-1 flex flex-col">
        {/* Clean Unboxed Metadata */}
        <div className="flex items-center justify-between gap-2 text-xs text-[#141715]/65 mb-1.5">
          <span className="truncate">
            {product.categoryName} · {product.intensity}
          </span>
          {product.isBestSeller ? (
            <span className="text-[#7A5A1A] font-semibold whitespace-nowrap shrink-0">
              Best Seller
            </span>
          ) : product.isNewArrival ? (
            <span className="text-[#0B3B2B] font-semibold whitespace-nowrap shrink-0">
              New Batch
            </span>
          ) : null}
        </div>

        <button
          type="button"
          onClick={() => onOpenDetail(product)}
          className="text-left cursor-pointer group/title focus-visible:outline-none focus-visible:underline"
        >
          <h3 className="font-display text-2xl font-semibold text-[#141715] group-hover/title:text-[#0B3B2B] transition-colors leading-snug line-clamp-1">
            {product.name}
          </h3>
        </button>

        <p className="text-sm text-[#141715]/70 mt-1.5 line-clamp-2 leading-relaxed">
          {product.topNotes
            ? `Notes: ${product.topNotes}${product.baseNotes ? ` · ${product.baseNotes}` : ''}`
            : product.description}
        </p>

        {/* Sillage & Longevity Rating Bar */}
        <ScentPerformanceBar product={product} variant="compact" />

        {/* Size Selector Tabs */}
        {product.variants.length > 0 && (
          <div className="mt-4 flex flex-wrap gap-1.5">
            {product.variants.map((variant) => {
              const active = selectedVariant?.id === variant.id;
              const outOfStock = variant.stockQuantity <= 0;
              return (
                <button
                  key={variant.id}
                  type="button"
                  disabled={outOfStock}
                  onClick={() => setSelectedVariantId(variant.id)}
                  className={`px-3 text-xs font-medium rounded-md border transition-colors whitespace-nowrap shrink-0 tabular-nums min-h-[44px] ${
                    active
                      ? 'bg-[#0B3B2B] text-[#F9F6F0] border-[#0B3B2B] cursor-pointer'
                      : outOfStock
                      ? 'bg-[#F1ECE1]/70 text-[#141715]/45 border-[#141715]/10 cursor-not-allowed line-through'
                      : 'bg-[#F9F6F0] text-[#141715]/85 border-[#141715]/15 hover:border-[#0B3B2B] cursor-pointer'
                  }`}
                >
                  {outOfStock ? `${variant.sizeLabel} · Sold out` : variant.sizeLabel}
                </button>
              );
            })}
          </div>
        )}

        {/* Complimentary 1ml Tester Vial Selector */}
        {totalStock > 0 && (
          <div className="mt-3">
            <label className="sr-only" htmlFor={`tester-vial-${product.id}`}>
              Choose a complimentary 1ml tester vial for {product.name}
            </label>
            <div
              className={`flex items-center gap-2 rounded-lg border px-2.5 transition-colors ${
                selectedTester
                  ? 'bg-[#FFFDF7] border-[#D4AF63]/75'
                  : 'bg-[#F9F6F0]/85 border-[#141715]/12 hover:border-[#D4AF63]/55'
              }`}
            >
              <Droplets
                className={`w-3.5 h-3.5 shrink-0 ${
                  selectedTester ? 'text-[#9C7624]' : 'text-[#7A5A1A]/75'
                }`}
                aria-hidden="true"
              />
              <select
                id={`tester-vial-${product.id}`}
                value={selectedTester}
                onChange={(e) => setSelectedTester(e.target.value)}
                className="w-full min-h-[38px] bg-transparent text-xs font-medium text-[#141715] focus:outline-none cursor-pointer truncate pr-1"
              >
                <option value="">Free 1ml tester vial (optional)</option>
                <option value="Perfumer's Surprise">Perfumer&apos;s Surprise · Free 1ml</option>
                {availableTesters.map((name) => (
                  <option key={name} value={name}>
                    {name} · Free 1ml
                  </option>
                ))}
              </select>
              {selectedTester && (
                <span className="text-[10px] font-bold uppercase tracking-wide text-[#7A5A1A] shrink-0">
                  Free
                </span>
              )}
            </div>
          </div>
        )}

        {/* Price + Add to Bag Footer */}
        <div className="mt-auto pt-4 flex items-center justify-between gap-3 border-t border-[#141715]/8">
          <div className="flex items-baseline gap-1.5 tabular-nums min-w-0">
            <span className="text-base font-bold text-[#141715]">
              {selectedVariant ? formatINR(selectedVariant.price) : '—'}
            </span>
            {discountPct > 0 && selectedVariant?.compareAtPrice && (
              <>
                <span className="text-xs text-[#141715]/45 line-through">
                  {formatINR(selectedVariant.compareAtPrice)}
                </span>
                <span className="text-xs font-semibold text-[#0B3B2B] whitespace-nowrap">
                  −{discountPct}%
                </span>
              </>
            )}
          </div>

          <button
            type="button"
            disabled={!selectedVariant || selectedVariant.stockQuantity <= 0 || totalStock <= 0}
            onClick={(e) => handleQuickAdd(e.currentTarget)}
            className={`inline-flex items-center justify-center gap-1.5 px-4 text-sm font-semibold rounded-lg disabled:opacity-45 disabled:cursor-not-allowed transition-all active:scale-95 whitespace-nowrap shrink-0 cursor-pointer min-h-[44px] ${
              justAdded
                ? 'bg-[#0B3B2B] text-[#F9F6F0]'
                : 'bg-[#141715] text-[#F9F6F0] hover:bg-[#0B3B2B]'
            }`}
          >
            {justAdded ? (
              <>
                <Check className="w-4 h-4 text-[#D4AF63]" />
                <span>Added</span>
              </>
            ) : (
              <>
                <Plus className="w-4 h-4" />
                <span>
                  {selectedVariant && selectedVariant.stockQuantity > 0
                    ? 'Add'
                    : 'Sold out'}
                </span>
              </>
            )}
          </button>
        </div>
      </div>
    </article>
  );
});
