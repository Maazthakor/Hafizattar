import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Clock,
  MessageCircle,
  Share2,
  ShoppingBag,
  Star,
  Truck,
  X,
} from 'lucide-react';
import { formatINR, getResponsiveSrcSet } from '../lib/imageUtils';
import {
  estimateDeliveryByPincode,
  getVariantPerMlInfo,
  type PincodeEstimate,
} from '../lib/storeLogic';
import { useFocusTrap } from '../lib/useFocusTrap';
import type { ProductDTO, ProductVariantDTO, ShopSettingsDTO } from '../types/store';
import { ScentPerformanceBar } from './ScentPerformanceBar';
import { PRODUCT_PLACEHOLDER } from '../lib/placeholder';

interface ProductDetailModalProps {
  product: ProductDTO;
  allProducts: ProductDTO[];
  whatsappNumber: string;
  deliverySettings?: Pick<
    ShopSettingsDTO,
    'storeState' | 'sameStateDeliveryDays' | 'otherStateDeliveryDays' | 'codEnabled'
  >;
  initialSize?: string;
  onClose: () => void;
  onAddToCart: (
    product: ProductDTO,
    variant: ProductVariantDTO,
    qty: number,
    sourceEl?: HTMLElement | null,
  ) => void;
  onSelectRelated: (product: ProductDTO) => void;
  onOpenShare: (product: ProductDTO, variant?: ProductVariantDTO) => void;
  onReviewSubmitted: () => void;
}

function splitNoteChips(raw?: string): string[] {
  if (!raw) return [];
  return raw
    .split(/[,/·]+/)
    .map((s) => s.trim())
    .filter(Boolean);
}

export function ProductDetailModal({
  product,
  allProducts,
  whatsappNumber,
  deliverySettings,
  initialSize,
  onClose,
  onAddToCart,
  onSelectRelated,
  onOpenShare,
  onReviewSubmitted,
}: ProductDetailModalProps) {
  const dialogRef = useRef<HTMLDivElement>(null);
  useFocusTrap(dialogRef, true, onClose);

  const pickInitialVariantId = () => {
    if (initialSize) {
      const matched = product.variants.find(
        (v) => v.sizeLabel.toLowerCase() === initialSize.toLowerCase() && v.stockQuantity > 0,
      );
      if (matched) return matched.id;
    }
    const firstInStock = product.variants.find((v) => v.stockQuantity > 0);
    return firstInStock?.id ?? product.variants[0]?.id ?? 0;
  };

  const [activeImgIndex, setActiveImgIndex] = useState(0);
  const [selectedVariantId, setSelectedVariantId] = useState<number>(pickInitialVariantId);
  const [quantity, setQuantity] = useState(1);
  const [copiedLink, setCopiedLink] = useState(false);
  const [pincodeInput, setPincodeInput] = useState('');
  const [pincodeResult, setPincodeResult] = useState<PincodeEstimate | null>(null);
  const [pincodeError, setPincodeError] = useState('');
  const [justAdded, setJustAdded] = useState(false);
  const closeTimerRef = useRef<number | null>(null);

  useEffect(() => {
    setActiveImgIndex(0);
    setQuantity(1);
    setCopiedLink(false);
    setJustAdded(false);
    setSelectedVariantId(pickInitialVariantId());
    if (closeTimerRef.current) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [product, initialSize]);

  useEffect(() => {
    return () => {
      if (closeTimerRef.current) window.clearTimeout(closeTimerRef.current);
    };
  }, []);

  // Review state
  const [authorName, setAuthorName] = useState('');
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState('');
  const [submittingReview, setSubmittingReview] = useState(false);
  const [reviewMsg, setReviewMsg] = useState('');

  const { perMlById, bestValueVariantId } = useMemo(
    () => getVariantPerMlInfo(product.variants),
    [product.variants],
  );

  const selectedVariant =
    product.variants.find((v) => v.id === selectedVariantId) ?? product.variants[0];
  const isSelectedOutOfStock = !selectedVariant || selectedVariant.stockQuantity <= 0;

  const relatedProducts = useMemo(() => {
    const family = product.fragranceFamily.toLowerCase();
    return allProducts
      .filter((p) => p.id !== product.id)
      .sort((a, b) => {
        const aScore =
          (a.categoryId && a.categoryId === product.categoryId ? 2 : 0) +
          (a.fragranceFamily.toLowerCase() === family ? 1 : 0);
        const bScore =
          (b.categoryId && b.categoryId === product.categoryId ? 2 : 0) +
          (b.fragranceFamily.toLowerCase() === family ? 1 : 0);
        return bScore - aScore;
      })
      .slice(0, 4);
  }, [allProducts, product]);

  const topChips = splitNoteChips(product.topNotes);
  const heartChips = splitNoteChips(product.middleNotes);
  const baseChips = splitNoteChips(product.baseNotes);
  const hasNotes = topChips.length > 0 || heartChips.length > 0 || baseChips.length > 0;
  const longevityText = product.longevity?.trim() || '';

  const avgRating =
    product.reviews.length > 0
      ? (
          product.reviews.reduce((sum, r) => sum + r.rating, 0) / product.reviews.length
        ).toFixed(1)
      : null;

  const sizeParam = selectedVariant
    ? `?size=${encodeURIComponent(selectedVariant.sizeLabel)}`
    : '';
  const shareUrl = `${window.location.origin}/product/${encodeURIComponent(product.slug)}${sizeParam}`;

  const handleCopyShare = async () => {
    await navigator.clipboard?.writeText(shareUrl);
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 2000);
  };

  const priceTxt = selectedVariant ? formatINR(selectedVariant.price) : '';
  const cleanWhatsapp = whatsappNumber.replace(/\D/g, '');
  const whatsappAskHref = cleanWhatsapp
    ? `https://wa.me/${cleanWhatsapp}?text=${encodeURIComponent(
        `Assalamu Alaikum, I have a question about ${product.name}${
          selectedVariant ? ` (${selectedVariant.sizeLabel} - ${priceTxt})` : ''
        }: ${shareUrl}`,
      )}`
    : '';

  const handleAddSelected = (sourceEl?: HTMLElement | null) => {
    if (!selectedVariant || selectedVariant.stockQuantity <= 0 || justAdded) return;
    onAddToCart(product, selectedVariant, quantity, sourceEl);
    setJustAdded(true);
    if (closeTimerRef.current) window.clearTimeout(closeTimerRef.current);
    closeTimerRef.current = window.setTimeout(() => {
      onClose();
    }, 460);
  };

  const handleReviewSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!authorName.trim() || !comment.trim()) return;
    setSubmittingReview(true);
    setReviewMsg('');
    try {
      const res = await fetch('/api/reviews', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          productId: product.id,
          authorName: authorName.trim(),
          rating,
          comment: comment.trim(),
        }),
      });
      if (!res.ok) {
        const d = await res.json();
        throw new Error(d.error || 'Could not submit review');
      }
      setAuthorName('');
      setComment('');
      setReviewMsg('Thank you — your review has been submitted and will appear after approval.');
      onReviewSubmitted();
    } catch (err) {
      setReviewMsg(err instanceof Error ? err.message : 'Unable to submit review.');
    } finally {
      setSubmittingReview(false);
    }
  };

  const mainImageUrl = product.images[activeImgIndex]?.url ?? product.images[0]?.url ?? '';
  const mainImageAlt = product.images[activeImgIndex]?.altText || `${product.name} attar bottle`;
  const codAvailable = Boolean(deliverySettings?.codEnabled);

  return (
    <div
      className="fixed inset-0 z-50 bg-[#0B0E0D]/70 backdrop-blur-sm overflow-y-auto p-0 sm:p-6 flex items-start justify-center"
      role="dialog"
      aria-modal="true"
      aria-labelledby="product-modal-title"
      onClick={onClose}
    >
      <div
        ref={dialogRef}
        tabIndex={-1}
        className="modal-enter bg-[#F9F6F0] border border-[#141715]/15 sm:rounded-2xl max-w-5xl w-full sm:my-4 overflow-hidden shadow-2xl flex flex-col max-h-[100dvh] sm:max-h-none outline-none"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top bar inside modal */}
        <div className="flex items-center justify-between px-4 sm:px-6 py-3 border-b border-[#141715]/10 bg-[#FFFFFF] shrink-0">
          <div className="text-xs sm:text-sm text-[#141715]/70 truncate">
            {product.categoryName} · {product.fragranceFamily}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close product details"
            className="w-11 h-11 rounded-lg flex items-center justify-center text-[#141715]/75 hover:text-[#141715] hover:bg-[#141715]/5 cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable body on mobile */}
        <div className="flex-1 overflow-y-auto pb-24 lg:pb-0">
          <div className="p-4 sm:p-8 grid grid-cols-1 lg:grid-cols-12 gap-6 sm:gap-8">
            {/* Left Column: Image Gallery + Notes */}
            <div className="lg:col-span-6 space-y-4">
              <div className="aspect-[4/3] rounded-xl overflow-hidden bg-[#F1ECE1] border border-[#141715]/10">
                <img
                  src={mainImageUrl || PRODUCT_PLACEHOLDER}
                  srcSet={getResponsiveSrcSet(mainImageUrl)}
                  sizes="(max-width: 1024px) 100vw, 50vw"
                  alt={mainImageAlt}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              </div>
              {product.images.length > 1 && (
                <div className="flex gap-2 overflow-x-auto pb-1">
                  {product.images.map((img, idx) => (
                    <button
                      key={img.id}
                      type="button"
                      onClick={() => setActiveImgIndex(idx)}
                      aria-label={`View photo ${idx + 1} of ${product.name}`}
                      className={`w-16 h-16 rounded-lg overflow-hidden border-2 shrink-0 cursor-pointer ${
                        activeImgIndex === idx ? 'border-[#0B3B2B]' : 'border-transparent opacity-70'
                      }`}
                    >
                      <img
                        src={img.url}
                        srcSet={getResponsiveSrcSet(img.url)}
                        sizes="64px"
                        loading="lazy"
                        alt={img.altText || `${product.name} photo ${idx + 1}`}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    </button>
                  ))}
                </div>
              )}

              {/* Scent Notes as Simple Chips + Optional Longevity */}
              {(hasNotes || longevityText) && (
                <div className="pt-4 border-t border-[#141715]/10 space-y-3">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <h3 className="font-display text-xl font-semibold text-[#141715]">
                      Scent Notes
                    </h3>
                    {longevityText && (
                      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#0B3B2B] bg-[#0B3B2B]/8 px-2.5 py-1 rounded-md">
                        <Clock className="w-3.5 h-3.5" />
                        <span>Longevity: {longevityText}</span>
                      </span>
                    )}
                  </div>

                  {topChips.length > 0 && (
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-xs font-semibold text-[#141715]/65 mr-1 w-12">Top</span>
                      {topChips.map((chip) => (
                        <span
                          key={`top-${chip}`}
                          className="text-xs px-2.5 py-1 rounded-md bg-[#FFFFFF] border border-[#141715]/12 text-[#141715]"
                        >
                          {chip}
                        </span>
                      ))}
                    </div>
                  )}

                  {heartChips.length > 0 && (
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-xs font-semibold text-[#141715]/65 mr-1 w-12">Heart</span>
                      {heartChips.map((chip) => (
                        <span
                          key={`heart-${chip}`}
                          className="text-xs px-2.5 py-1 rounded-md bg-[#FFFFFF] border border-[#141715]/12 text-[#141715]"
                        >
                          {chip}
                        </span>
                      ))}
                    </div>
                  )}

                  {baseChips.length > 0 && (
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-xs font-semibold text-[#141715]/65 mr-1 w-12">Base</span>
                      {baseChips.map((chip) => (
                        <span
                          key={`base-${chip}`}
                          className="text-xs px-2.5 py-1 rounded-md bg-[#FFFFFF] border border-[#141715]/12 text-[#141715]"
                        >
                          {chip}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Right Column: Purchase Module */}
            <div className="lg:col-span-6 flex flex-col">
              <h2
                id="product-modal-title"
                className="font-display text-3xl sm:text-4xl font-semibold text-[#141715] leading-tight"
              >
                {product.name}
              </h2>

              <div className="flex flex-wrap items-center gap-2.5 mt-2 text-sm text-[#141715]/75">
                {avgRating && (
                  <>
                    <span className="inline-flex items-center gap-1 font-medium text-[#7A5A1A]">
                      <Star className="w-4 h-4 fill-current" />
                      {avgRating} ({product.reviews.length})
                    </span>
                    <span aria-hidden="true">·</span>
                  </>
                )}
                <span>Alcohol-free oil</span>
                <span aria-hidden="true">·</span>
                <span>{product.intensity}</span>
              </div>

              <p className="mt-4 text-base text-[#141715]/85 leading-relaxed">
                {product.description}
              </p>

              {/* Interactive Sillage & Longevity Rating Bar */}
              <div className="mt-5">
                <ScentPerformanceBar product={product} variant="detailed" />
              </div>

              {/* Size Selector with Price per ml & Best Value Highlight */}
              <div className="mt-6">
                <div className="flex items-center justify-between mb-2.5">
                  <span className="text-sm font-semibold text-[#141715]">
                    Choose size
                  </span>
                  {selectedVariant && (
                    <span
                      className={`text-xs font-semibold tabular-nums ${
                        isSelectedOutOfStock ? 'text-[#991B1B]' : 'text-[#0B3B2B]'
                      }`}
                    >
                      {isSelectedOutOfStock
                        ? 'Sold out'
                        : selectedVariant.stockQuantity <= 5
                        ? `Only ${selectedVariant.stockQuantity} left`
                        : 'In stock'}
                    </span>
                  )}
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                  {product.variants.map((variant) => {
                    const active = selectedVariant?.id === variant.id;
                    const soldOut = variant.stockQuantity <= 0;
                    const perMl = perMlById[variant.id];
                    const isBestValue = bestValueVariantId === variant.id && !soldOut;
                    return (
                      <button
                        key={variant.id}
                        type="button"
                        disabled={soldOut}
                        onClick={() => {
                          if (!soldOut) {
                            setSelectedVariantId(variant.id);
                            setQuantity((q) => Math.min(q, Math.max(1, variant.stockQuantity)));
                          }
                        }}
                        className={`relative p-3 min-h-[68px] rounded-xl border text-left transition-colors tabular-nums ${
                          soldOut
                            ? 'bg-[#F1ECE1]/70 text-[#141715]/45 border-[#141715]/10 cursor-not-allowed'
                            : active
                            ? 'bg-[#0B3B2B] text-[#F9F6F0] border-[#0B3B2B] cursor-pointer'
                            : isBestValue
                            ? 'bg-[#FFFFFF] text-[#141715] border-[#B68D40] hover:border-[#0B3B2B] cursor-pointer'
                            : 'bg-[#FFFFFF] text-[#141715] border-[#141715]/15 hover:border-[#0B3B2B] cursor-pointer'
                        }`}
                      >
                        {isBestValue && (
                          <span
                            className={`absolute -top-2.5 left-2.5 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide rounded ${
                              active
                                ? 'bg-[#D4AF63] text-[#141715]'
                                : 'bg-[#0B3B2B] text-[#F9F6F0]'
                            }`}
                          >
                            Best value
                          </span>
                        )}
                        <div className="text-sm font-semibold">{variant.sizeLabel}</div>
                        <div className={`text-base font-bold mt-0.5 ${soldOut ? 'line-through' : ''}`}>
                          {formatINR(variant.price)}
                        </div>
                        <div
                          className={`text-xs mt-0.5 ${
                            soldOut
                              ? 'text-[#991B1B] font-semibold'
                              : active
                              ? 'text-[#F9F6F0]/80'
                              : 'text-[#141715]/60'
                          }`}
                        >
                          {soldOut ? 'Sold out' : perMl ? `${formatINR(perMl)}/ml` : '—'}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Quantity + Primary Buy CTA */}
              <div className="mt-6 flex flex-wrap items-center gap-3">
                <div className="flex items-center border border-[#141715]/15 rounded-xl bg-[#FFFFFF] h-11">
                  <button
                    type="button"
                    aria-label="Decrease quantity"
                    disabled={isSelectedOutOfStock}
                    onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                    className="w-11 h-11 text-base font-semibold hover:bg-[#141715]/5 cursor-pointer disabled:opacity-40"
                  >
                    −
                  </button>
                  <span className="px-3 text-base font-semibold tabular-nums">{quantity}</span>
                  <button
                    type="button"
                    aria-label="Increase quantity"
                    disabled={isSelectedOutOfStock}
                    onClick={() =>
                      setQuantity((q) =>
                        Math.min(selectedVariant?.stockQuantity || 1, q + 1),
                      )
                    }
                    className="w-11 h-11 text-base font-semibold hover:bg-[#141715]/5 cursor-pointer disabled:opacity-40"
                  >
                    +
                  </button>
                </div>

                <button
                  type="button"
                  disabled={isSelectedOutOfStock}
                  onClick={(e) => handleAddSelected(e.currentTarget)}
                  className="btn-primary flex-1 min-w-[200px] tabular-nums"
                >
                  {justAdded ? (
                    <>
                      <Check className="w-4 h-4 text-[#D4AF63]" />
                      <span>Added to Bag</span>
                    </>
                  ) : (
                    <>
                      <ShoppingBag className="w-4 h-4" />
                      <span>
                        {isSelectedOutOfStock
                          ? 'Sold out'
                          : `Add to Bag · ${formatINR(selectedVariant.price * quantity)}`}
                      </span>
                    </>
                  )}
                </button>
              </div>

              {/* Ask on WhatsApp + Share */}
              <div className="mt-4 flex flex-wrap items-center gap-2.5">
                {whatsappAskHref && (
                  <a
                    href={whatsappAskHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="btn-secondary text-sm"
                  >
                    <MessageCircle className="w-4 h-4 text-[#0B3B2B]" />
                    <span>Ask on WhatsApp</span>
                  </a>
                )}
                <button
                  type="button"
                  onClick={() => onOpenShare(product, selectedVariant)}
                  className="btn-secondary text-sm"
                >
                  <Share2 className="w-4 h-4 text-[#7A5A1A]" />
                  <span>Share</span>
                </button>
                <button
                  type="button"
                  onClick={handleCopyShare}
                  className="btn-secondary text-sm"
                >
                  {copiedLink ? (
                    <Check className="w-4 h-4 text-[#0B3B2B]" />
                  ) : (
                    <Share2 className="w-4 h-4" />
                  )}
                  <span>{copiedLink ? 'Copied' : 'Copy Link'}</span>
                </button>
              </div>

              {/* Delivery Estimator Box */}
              <div className="mt-5 p-4 rounded-xl bg-[#FFFFFF] border border-[#141715]/10 space-y-2.5">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <span className="inline-flex items-center gap-2 text-sm font-semibold text-[#141715]">
                    <Truck className="w-4 h-4 text-[#0B3B2B]" />
                    <span>Check delivery</span>
                  </span>
                  <span
                    className={`text-xs font-medium ${
                      codAvailable ? 'text-[#0B3B2B]' : 'text-[#141715]/65'
                    }`}
                  >
                    {codAvailable ? 'COD available' : 'Prepaid only (Razorpay / UPI)'}
                  </span>
                </div>

                <div className="flex gap-2">
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    aria-label="6-digit Indian pincode"
                    value={pincodeInput}
                    onChange={(e) => {
                      const digits = e.target.value.replace(/\D/g, '').slice(0, 6);
                      setPincodeInput(digits);
                      setPincodeError('');
                      if (digits.length < 6) setPincodeResult(null);
                    }}
                    placeholder="Enter 6-digit pincode"
                    className="flex-1 min-h-[44px] px-3.5 text-base rounded-lg border border-[#141715]/15 bg-[#F9F6F0] tabular-nums focus:outline-none focus:border-[#0B3B2B]"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      const res = estimateDeliveryByPincode(
                        pincodeInput,
                        new Date(),
                        deliverySettings,
                      );
                      if (!res) {
                        setPincodeResult(null);
                        setPincodeError('Enter a valid 6-digit Indian pincode.');
                      } else {
                        setPincodeError('');
                        setPincodeResult(res);
                      }
                    }}
                    className="min-h-[44px] px-5 text-sm font-semibold rounded-lg bg-[#141715] text-[#F9F6F0] hover:bg-[#0B3B2B] cursor-pointer"
                  >
                    Check
                  </button>
                </div>

                {pincodeError && (
                  <p className="text-sm text-[#991B1B]" role="alert">
                    {pincodeError}
                  </p>
                )}
                {pincodeResult && (
                  <p className="text-sm text-[#0B3B2B]">
                    Estimated delivery: <strong>{pincodeResult.estimatedDateRange}</strong> (
                    {pincodeResult.estimatedDays}, {pincodeResult.region}). Delivery dates are
                    estimates, not guarantees.{' '}
                    {codAvailable ? 'Cash on Delivery is available.' : 'Online payment required.'}
                  </p>
                )}
              </div>

              {/* Pairs well with (4 max) */}
              {relatedProducts.length > 0 && (
                <div className="mt-7 pt-5 border-t border-[#141715]/10">
                  <h3 className="font-display text-2xl font-semibold text-[#141715] mb-3">
                    Pairs well with
                  </h3>
                  <div className="grid grid-cols-2 gap-2.5">
                    {relatedProducts.map((rel) => {
                      const relVar =
                        rel.variants.find((v) => v.stockQuantity > 0) ?? rel.variants[0];
                      const relSoldOut = !relVar || relVar.stockQuantity <= 0;
                      return (
                        <div
                          key={rel.id}
                          className="bg-[#FFFFFF] border border-[#141715]/10 rounded-xl p-3 flex flex-col justify-between gap-2"
                        >
                          <button
                            type="button"
                            onClick={() => onSelectRelated(rel)}
                            className="text-left cursor-pointer"
                          >
                            <div className="text-sm font-semibold text-[#141715] line-clamp-1 hover:text-[#0B3B2B]">
                              {rel.name}
                            </div>
                            <div className="text-xs text-[#141715]/65 mt-0.5 tabular-nums">
                              {relVar
                                ? `${relVar.sizeLabel} · ${formatINR(relVar.price)}`
                                : rel.fragranceFamily}
                            </div>
                          </button>
                          <button
                            type="button"
                            disabled={relSoldOut}
                            onClick={(e) => relVar && onAddToCart(rel, relVar, 1, e.currentTarget)}
                            className="min-h-[44px] w-full px-3 rounded-lg border border-[#141715]/15 text-xs font-semibold text-[#0B3B2B] hover:bg-[#0B3B2B] hover:text-[#F9F6F0] disabled:opacity-40 disabled:cursor-not-allowed transition-all active:scale-95 cursor-pointer"
                          >
                            {relSoldOut ? 'Sold out' : '+ Add'}
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Customer Reviews Section */}
          <div className="px-4 sm:px-8 py-6 bg-[#FFFFFF] border-t border-[#141715]/10 grid grid-cols-1 lg:grid-cols-12 gap-8">
            <div className="lg:col-span-7 space-y-4">
              <h3 className="font-display text-2xl font-semibold text-[#141715]">
                Customer Reviews
              </h3>
              {product.reviews.length === 0 ? (
                <p className="text-sm text-[#141715]/65">
                  No published reviews for {product.name} yet.
                </p>
              ) : (
                <div className="space-y-3">
                  {product.reviews.map((rev) => (
                    <div
                      key={rev.id}
                      className="p-4 rounded-xl bg-[#F9F6F0] border border-[#141715]/8"
                    >
                      <div className="flex items-center justify-between text-sm">
                        <span className="font-semibold text-[#141715]">{rev.authorName}</span>
                        <span
                          className="text-[#7A5A1A] font-medium tabular-nums"
                          aria-label={`${rev.rating} out of 5 stars`}
                        >
                          {'★'.repeat(rev.rating)}
                        </span>
                      </div>
                      <p className="text-sm sm:text-base text-[#141715]/80 mt-1.5 leading-relaxed">
                        {rev.comment}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <form onSubmit={handleReviewSubmit} className="lg:col-span-5 space-y-3">
              <h3 className="text-base font-semibold text-[#141715]">Write a review</h3>
              <input
                type="text"
                aria-label="Your name and city"
                placeholder="Your name and city"
                value={authorName}
                onChange={(e) => setAuthorName(e.target.value)}
                required
                className="w-full min-h-[44px] px-3.5 text-base rounded-lg border border-[#141715]/15 bg-[#F9F6F0] focus:outline-none focus:border-[#0B3B2B]"
              />
              <div className="flex items-center gap-2 text-sm text-[#141715]/75">
                <span>Rating:</span>
                {[1, 2, 3, 4, 5].map((n) => (
                  <button
                    key={n}
                    type="button"
                    aria-label={`Rate ${n} star${n > 1 ? 's' : ''}`}
                    onClick={() => setRating(n)}
                    className={`w-11 h-11 rounded-lg border cursor-pointer text-base ${
                      rating >= n
                        ? 'bg-[#B68D40] text-[#FFFFFF] border-[#B68D40]'
                        : 'bg-[#F9F6F0] text-[#141715]/50 border-[#141715]/15'
                    }`}
                  >
                    ★
                  </button>
                ))}
              </div>
              <textarea
                rows={3}
                aria-label="Your review"
                placeholder="Share your honest thoughts on the scent..."
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                required
                className="w-full px-3.5 py-2.5 text-base rounded-lg border border-[#141715]/15 bg-[#F9F6F0] focus:outline-none focus:border-[#0B3B2B]"
              />
              <button type="submit" disabled={submittingReview} className="btn-primary w-full">
                {submittingReview ? 'Submitting...' : 'Submit Review'}
              </button>
              {reviewMsg && <p className="text-sm text-[#0B3B2B] font-medium">{reviewMsg}</p>}
            </form>
          </div>
        </div>

        {/* Sticky Bottom Bar on Mobile */}
        <div className="lg:hidden fixed bottom-0 left-0 right-0 z-10 bg-[#FFFFFF] border-t border-[#141715]/15 px-4 py-3 flex items-center justify-between gap-3 shadow-lg">
          <div className="min-w-0 tabular-nums">
            <div className="text-xs text-[#141715]/65 truncate">
              {selectedVariant ? selectedVariant.sizeLabel : product.name}
            </div>
            <div className="text-lg font-bold text-[#141715]">
              {isSelectedOutOfStock ? 'Sold out' : formatINR(selectedVariant.price * quantity)}
            </div>
          </div>
          <button
            type="button"
            disabled={isSelectedOutOfStock}
            onClick={(e) => handleAddSelected(e.currentTarget)}
            className="btn-primary shrink-0 px-6"
          >
            {justAdded ? (
              <>
                <Check className="w-4 h-4 text-[#D4AF63]" />
                <span>Added</span>
              </>
            ) : (
              <>
                <ShoppingBag className="w-4 h-4" />
                <span>{isSelectedOutOfStock ? 'Sold out' : 'Add to Bag'}</span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
