import { useEffect, useRef, useState } from 'react';
import { ArrowRight, Check, Minus, Plus, ShoppingBag, X } from 'lucide-react';
import { formatINR, getResponsiveSrcSet } from '../lib/imageUtils';
import { triggerParticleBurst } from '../lib/particleBurst';
import type { ProductDTO, ProductVariantDTO } from '../types/store';
import { ScentPerformanceBar } from './ScentPerformanceBar';

interface QuickViewModalProps {
  product: ProductDTO;
  onClose: () => void;
  onAddToCart: (
    product: ProductDTO,
    variant: ProductVariantDTO,
    qty: number,
    sourceEl?: HTMLElement | null,
  ) => void;
  onOpenFullDetail: (product: ProductDTO, sizeLabel?: string) => void;
}

export function QuickViewModal({
  product,
  onClose,
  onAddToCart,
  onOpenFullDetail,
}: QuickViewModalProps) {
  const defaultVariant =
    product.variants.find((v) => v.stockQuantity > 0) ?? product.variants[0];

  const [selectedVariantId, setSelectedVariantId] = useState<number>(
    defaultVariant?.id ?? 0,
  );
  const [activeImageIdx, setActiveImageIdx] = useState(0);
  const [qty, setQty] = useState(1);
  const [justAdded, setJustAdded] = useState(false);
  const lastBadgeBurstRef = useRef(0);

  useEffect(() => {
    const nextDefault =
      product.variants.find((v) => v.stockQuantity > 0) ?? product.variants[0];
    setSelectedVariantId(nextDefault?.id ?? 0);
    setActiveImageIdx(0);
    setQty(1);
    setJustAdded(false);
  }, [product]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [onClose]);

  const selectedVariant =
    product.variants.find((v) => v.id === selectedVariantId) ?? product.variants[0];
  const images = product.images ?? [];
  const activeImage = images[activeImageIdx]?.url ?? images[0]?.url ?? '';
  const maxStock = selectedVariant?.stockQuantity ?? 0;
  const discountPct =
    selectedVariant?.compareAtPrice && selectedVariant.compareAtPrice > selectedVariant.price
      ? Math.round(
          ((selectedVariant.compareAtPrice - selectedVariant.price) /
            selectedVariant.compareAtPrice) *
            100,
        )
      : 0;

  const handleSelectVariant = (variant: ProductVariantDTO) => {
    if (variant.stockQuantity <= 0) return;
    setSelectedVariantId(variant.id);
    setQty((prev) => Math.min(Math.max(1, prev), variant.stockQuantity));
    setJustAdded(false);
  };

  const handleAdd = (sourceEl?: HTMLElement | null) => {
    if (!selectedVariant || selectedVariant.stockQuantity <= 0) return;
    onAddToCart(product, selectedVariant, qty, sourceEl);
    setJustAdded(true);
    window.setTimeout(() => {
      setJustAdded(false);
      onClose();
    }, 520);
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-[#0B0E0D]/60 backdrop-blur-xs flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="quick-view-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="modal-enter relative w-full max-w-2xl bg-[#FFFFFF] border border-[#D4AF63]/35 rounded-2xl shadow-2xl overflow-hidden max-h-[92vh] overflow-y-auto">
        <button
          type="button"
          onClick={onClose}
          aria-label="Close quick view"
          className="absolute top-3 right-3 z-20 w-10 h-10 rounded-full bg-[#F9F6F0]/92 border border-[#141715]/12 text-[#141715] flex items-center justify-center hover:bg-[#FFFFFF] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0B3B2B]"
        >
          <X className="w-4 h-4" />
        </button>

        <div className="grid grid-cols-1 sm:grid-cols-[0.95fr_1.05fr]">
          {/* Image Column */}
          <div className="bg-[#F1ECE1] flex flex-col">
            <div className="relative aspect-[4/3] sm:aspect-auto sm:flex-1 min-h-[240px] sm:min-h-[360px] overflow-hidden">
              {activeImage ? (
                <img
                  src={activeImage}
                  srcSet={getResponsiveSrcSet(activeImage)}
                  sizes="(max-width: 640px) 100vw, 320px"
                  alt={product.name}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="w-full h-full flex flex-col items-center justify-center bg-gradient-to-br from-[#0B3B2B] to-[#141715] text-[#D4AF63] p-6 text-center">
                  <span className="font-display text-2xl font-semibold">{product.name}</span>
                  <span className="text-xs text-[#F9F6F0]/75 mt-1">{product.fragranceFamily}</span>
                </div>
              )}

              {product.fragranceFamily && (
                <button
                  type="button"
                  aria-label={`${product.fragranceFamily} fragrance family`}
                  onMouseEnter={(e) => {
                    const now = Date.now();
                    if (now - lastBadgeBurstRef.current < 450) return;
                    lastBadgeBurstRef.current = now;
                    triggerParticleBurst(e.currentTarget, e);
                  }}
                  onClick={(e) => {
                    e.stopPropagation();
                    lastBadgeBurstRef.current = Date.now();
                    triggerParticleBurst(e.currentTarget, e);
                  }}
                  className="fragrance-family-badge absolute bottom-3 left-3 z-10 inline-flex items-center gap-1.5 rounded-full border bg-[#F9F6F0]/92 backdrop-blur-sm px-2.5 py-1 text-[11px] font-semibold tracking-wide text-[#141715] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D4AF63]"
                >
                  <span
                    className="fragrance-family-badge-dot h-1.5 w-1.5 rounded-full shrink-0"
                    aria-hidden="true"
                  />
                  <span>{product.fragranceFamily}</span>
                </button>
              )}
            </div>

            {images.length > 1 && (
              <div className="flex gap-2 p-2.5 bg-[#F9F6F0] border-t border-[#141715]/8 overflow-x-auto no-scrollbar">
                {images.slice(0, 4).map((img, idx) => (
                  <button
                    key={img.id ?? idx}
                    type="button"
                    onClick={() => setActiveImageIdx(idx)}
                    aria-label={`Show image ${idx + 1} for ${product.name}`}
                    className={`w-12 h-12 rounded-lg overflow-hidden border-2 shrink-0 cursor-pointer transition-colors ${
                      idx === activeImageIdx
                        ? 'border-[#0B3B2B]'
                        : 'border-transparent opacity-70 hover:opacity-100'
                    }`}
                  >
                    <img
                      src={img.url}
                      alt=""
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Controls Column */}
          <div className="p-5 sm:p-6 flex flex-col">
            <div className="flex items-center justify-between gap-2 text-xs text-[#141715]/65 pr-8">
              <span className="truncate font-medium">
                {product.categoryName} · {product.intensity}
              </span>
              {product.isBestSeller && (
                <span className="text-[#7A5A1A] font-semibold whitespace-nowrap shrink-0">
                  Best Seller
                </span>
              )}
            </div>

            <h2
              id="quick-view-title"
              className="font-display text-3xl font-semibold text-[#141715] leading-tight mt-1.5 pr-6"
            >
              {product.name}
            </h2>

            {(product.topNotes || product.description) && (
              <p className="text-sm text-[#141715]/72 mt-2 line-clamp-2 leading-relaxed">
                {product.topNotes
                  ? `Notes: ${product.topNotes}${product.middleNotes ? ` · ${product.middleNotes}` : ''}${product.baseNotes ? ` · ${product.baseNotes}` : ''}`
                  : product.description}
              </p>
            )}

            <ScentPerformanceBar product={product} variant="compact" />

            {/* Price */}
            <div className="mt-4 flex items-baseline gap-2 tabular-nums">
              <span className="text-2xl font-bold text-[#141715]">
                {selectedVariant ? formatINR(selectedVariant.price) : '—'}
              </span>
              {discountPct > 0 && selectedVariant?.compareAtPrice && (
                <>
                  <span className="text-sm text-[#141715]/45 line-through">
                    {formatINR(selectedVariant.compareAtPrice)}
                  </span>
                  <span className="text-xs font-semibold text-[#0B3B2B]">
                    Save {discountPct}%
                  </span>
                </>
              )}
            </div>

            {/* Instant Variant Selector */}
            {product.variants.length > 0 && (
              <div className="mt-4">
                <div className="flex items-center justify-between text-xs mb-2">
                  <span className="font-semibold text-[#141715]">Select Bottle Size</span>
                  {selectedVariant && (
                    <span className="text-[#141715]/60 tabular-nums">
                      {selectedVariant.stockQuantity > 0
                        ? selectedVariant.stockQuantity <= 5
                          ? `Only ${selectedVariant.stockQuantity} left`
                          : 'In stock'
                        : 'Sold out'}
                    </span>
                  )}
                </div>
                <div className="grid grid-cols-2 sm:flex sm:flex-wrap gap-2">
                  {product.variants.map((variant) => {
                    const active = selectedVariant?.id === variant.id;
                    const outOfStock = variant.stockQuantity <= 0;
                    return (
                      <button
                        key={variant.id}
                        type="button"
                        disabled={outOfStock}
                        onClick={() => handleSelectVariant(variant)}
                        className={`min-h-[44px] px-3.5 py-2 rounded-lg border text-xs font-semibold transition-all tabular-nums flex items-center justify-between sm:justify-center gap-2 ${
                          active
                            ? 'bg-[#0B3B2B] text-[#F9F6F0] border-[#0B3B2B] shadow-sm cursor-pointer'
                            : outOfStock
                            ? 'bg-[#F1ECE1]/70 text-[#141715]/45 border-[#141715]/10 cursor-not-allowed line-through'
                            : 'bg-[#F9F6F0] text-[#141715] border-[#141715]/15 hover:border-[#0B3B2B] cursor-pointer'
                        }`}
                      >
                        <span>{variant.sizeLabel}</span>
                        <span className={active ? 'text-[#D4AF63]' : 'text-[#141715]/60'}>
                          {outOfStock ? 'Out' : formatINR(variant.price)}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Quantity + Add to Bag */}
            <div className="mt-auto pt-5 flex items-center gap-2.5">
              <div className="inline-flex items-center border border-[#141715]/15 rounded-lg bg-[#F9F6F0] shrink-0">
                <button
                  type="button"
                  aria-label="Decrease quantity"
                  disabled={qty <= 1 || maxStock <= 0}
                  onClick={() => setQty((prev) => Math.max(1, prev - 1))}
                  className="w-10 h-11 flex items-center justify-center text-[#141715] hover:bg-[#F1ECE1] disabled:opacity-40 rounded-l-lg cursor-pointer"
                >
                  <Minus className="w-3.5 h-3.5" />
                </button>
                <span className="w-8 text-center text-sm font-semibold tabular-nums text-[#141715]">
                  {qty}
                </span>
                <button
                  type="button"
                  aria-label="Increase quantity"
                  disabled={maxStock <= 0 || qty >= maxStock}
                  onClick={() => setQty((prev) => Math.min(maxStock, prev + 1))}
                  className="w-10 h-11 flex items-center justify-center text-[#141715] hover:bg-[#F1ECE1] disabled:opacity-40 rounded-r-lg cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
              </div>

              <button
                type="button"
                disabled={!selectedVariant || maxStock <= 0}
                onClick={(e) => handleAdd(e.currentTarget)}
                className="flex-1 min-h-[44px] px-4 rounded-lg bg-[#0B3B2B] text-[#F9F6F0] text-sm font-semibold hover:bg-[#07291E] disabled:opacity-45 disabled:cursor-not-allowed transition-colors inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                {justAdded ? (
                  <>
                    <Check className="w-4 h-4 text-[#D4AF63]" />
                    <span>Added to Bag</span>
                  </>
                ) : (
                  <>
                    <ShoppingBag className="w-4 h-4 text-[#D4AF63]" />
                    <span>
                      {maxStock > 0 && selectedVariant
                        ? `Add · ${formatINR(selectedVariant.price * qty)}`
                        : 'Sold out'}
                    </span>
                  </>
                )}
              </button>
            </div>

            <button
              type="button"
              onClick={() => {
                const chosenSize = selectedVariant?.sizeLabel;
                onClose();
                onOpenFullDetail(product, chosenSize);
              }}
              className="mt-3 pt-3 border-t border-[#141715]/8 text-xs font-semibold text-[#0B3B2B] hover:underline inline-flex items-center justify-center gap-1.5 min-h-[36px] cursor-pointer"
            >
              <span>View full notes, reviews & bottle details</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
