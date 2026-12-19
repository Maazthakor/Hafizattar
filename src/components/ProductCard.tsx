import { memo, useEffect, useState } from 'react';
import { Check, Heart, Plus, Scale, Share2 } from 'lucide-react';
import { formatINR, getResponsiveSrcSet } from '../lib/imageUtils';
import type { ProductDTO, ProductVariantDTO } from '../types/store';

interface ProductCardProps {
  product: ProductDTO;
  isWishlisted: boolean;
  isCompared: boolean;
  onToggleWishlist: (productId: number) => void;
  onToggleCompare: (productId: number) => void;
  onOpenDetail: (product: ProductDTO) => void;
  onAddToCart: (product: ProductDTO, variant: ProductVariantDTO, qty: number) => void;
  onShare: (product: ProductDTO, variant?: ProductVariantDTO) => void;
}

export const ProductCard = memo(function ProductCard({
  product,
  isWishlisted,
  isCompared,
  onToggleWishlist,
  onToggleCompare,
  onOpenDetail,
  onAddToCart,
  onShare,
}: ProductCardProps) {
  const [selectedVariantId, setSelectedVariantId] = useState<number>(
    product.variants[0]?.id ?? 0,
  );
  const [imgError, setImgError] = useState(false);
  const [justAdded, setJustAdded] = useState(false);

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

  const handleQuickAdd = () => {
    if (!selectedVariant || selectedVariant.stockQuantity <= 0 || totalStock <= 0) return;
    onAddToCart(product, selectedVariant, 1);
    setJustAdded(true);
    window.setTimeout(() => setJustAdded(false), 1200);
  };

  return (
    <article className="group product-card-luxury bg-[#FFFFFF] border border-[#141715]/10 rounded-xl overflow-hidden flex flex-col">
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

        {/* Quiet Frosted Corner Actions */}
        <div className="absolute top-3 right-3 flex items-center gap-1.5">
          <button
            type="button"
            aria-label={`Share ${product.name}`}
            onClick={() => onShare(product, selectedVariant)}
            title="Share Attar Flacon"
            className="w-9 h-9 rounded-lg flex items-center justify-center border backdrop-blur-sm transition-colors cursor-pointer bg-[#F9F6F0]/88 text-[#141715]/80 border-[#141715]/10 hover:bg-[#FFFFFF] hover:text-[#0B3B2B] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0B3B2B]"
          >
            <Share2 className="w-4 h-4" />
          </button>
          <button
            type="button"
            aria-label={isCompared ? 'Remove from scent comparison' : 'Compare fragrance'}
            onClick={() => onToggleCompare(product.id)}
            title={isCompared ? 'Remove from Comparison' : 'Compare Attar'}
            className={`w-9 h-9 rounded-lg flex items-center justify-center border backdrop-blur-sm transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0B3B2B] ${
              isCompared
                ? 'bg-[#0B3B2B] text-[#F9F6F0] border-[#0B3B2B]'
                : 'bg-[#F9F6F0]/88 text-[#141715]/80 border-[#141715]/10 hover:bg-[#FFFFFF]'
            }`}
          >
            <Scale className="w-4 h-4" />
          </button>
          <button
            type="button"
            aria-label={isWishlisted ? 'Remove from wishlist' : 'Save to wishlist'}
            onClick={() => onToggleWishlist(product.id)}
            title={isWishlisted ? 'Saved to Wishlist' : 'Save to Wishlist'}
            className={`w-9 h-9 rounded-lg flex items-center justify-center border backdrop-blur-sm transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0B3B2B] ${
              isWishlisted
                ? 'bg-[#B68D40] text-[#FFFFFF] border-[#B68D40]'
                : 'bg-[#F9F6F0]/88 text-[#141715]/80 border-[#141715]/10 hover:bg-[#FFFFFF]'
            }`}
          >
            <Heart className={`w-4 h-4 ${isWishlisted ? 'fill-current' : ''}`} />
          </button>
        </div>
      </div>

      {/* Product Details */}
      <div className="p-5 flex-1 flex flex-col">
        {/* Clean Unboxed Metadata (Zero Pills) */}
        <div className="flex items-center justify-between gap-2 text-xs text-[#141715]/60 mb-1.5">
          <span className="truncate">
            {product.categoryName} · {product.intensity}
          </span>
          {product.isBestSeller ? (
            <span className="text-[#8E6923] font-medium whitespace-nowrap shrink-0">
              Best Seller
            </span>
          ) : product.isNewArrival ? (
            <span className="text-[#0B3B2B] font-medium whitespace-nowrap shrink-0">
              New Batch
            </span>
          ) : null}
        </div>

        <button
          type="button"
          onClick={() => onOpenDetail(product)}
          className="text-left cursor-pointer group/title focus-visible:outline-none focus-visible:underline"
        >
          <h3 className="font-display text-[22px] font-semibold text-[#141715] group-hover/title:text-[#0B3B2B] transition-colors leading-snug line-clamp-1">
            {product.name}
          </h3>
        </button>

        <p className="text-xs text-[#141715]/65 mt-1.5 line-clamp-2 leading-relaxed">
          {product.topNotes
            ? `Notes: ${product.topNotes} · ${product.baseNotes}`
            : product.description}
        </p>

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
                  className={`px-2.5 py-1.5 text-xs font-medium rounded-md border transition-colors whitespace-nowrap shrink-0 tabular-nums cursor-pointer min-h-[32px] ${
                    active
                      ? 'bg-[#0B3B2B] text-[#F9F6F0] border-[#0B3B2B]'
                      : outOfStock
                      ? 'bg-[#F1ECE1]/60 text-[#141715]/35 border-[#141715]/10 cursor-not-allowed line-through'
                      : 'bg-[#F9F6F0] text-[#141715]/80 border-[#141715]/15 hover:border-[#0B3B2B]'
                  }`}
                >
                  {variant.sizeLabel}
                </button>
              );
            })}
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
                <span className="text-xs text-[#141715]/40 line-through">
                  {formatINR(selectedVariant.compareAtPrice)}
                </span>
                <span className="text-[11px] font-semibold text-[#0B3B2B] whitespace-nowrap">
                  −{discountPct}%
                </span>
              </>
            )}
          </div>

          <button
            type="button"
            disabled={!selectedVariant || selectedVariant.stockQuantity <= 0 || totalStock <= 0}
            onClick={handleQuickAdd}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg disabled:opacity-40 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0 cursor-pointer min-h-[38px] ${
              justAdded
                ? 'bg-[#0B3B2B] text-[#F9F6F0]'
                : 'bg-[#141715] text-[#F9F6F0] hover:bg-[#0B3B2B]'
            }`}
          >
            {justAdded ? (
              <>
                <Check className="w-3.5 h-3.5 text-[#D4AF63]" />
                <span>Added</span>
              </>
            ) : (
              <>
                <Plus className="w-3.5 h-3.5" />
                <span>
                  {selectedVariant && selectedVariant.stockQuantity > 0
                    ? 'Add to Bag'
                    : 'Out of Stock'}
                </span>
              </>
            )}
          </button>
        </div>
      </div>
    </article>
  );
});
