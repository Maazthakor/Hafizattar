import { useEffect, useState } from 'react';
import { Check, MessageCircle, Share2, ShoppingBag, Star, Truck, X } from 'lucide-react';
import { formatINR, getResponsiveSrcSet } from '../lib/imageUtils';
import { estimateDeliveryByPincode, type PincodeEstimate } from '../lib/storeLogic';
import type { ProductDTO, ProductVariantDTO, ShopSettingsDTO } from '../types/store';

interface ProductDetailModalProps {
  product: ProductDTO;
  allProducts: ProductDTO[];
  whatsappNumber: string;
  deliverySettings?: Pick<
    ShopSettingsDTO,
    'storeState' | 'sameStateDeliveryDays' | 'otherStateDeliveryDays'
  >;
  initialSize?: string;
  onClose: () => void;
  onAddToCart: (product: ProductDTO, variant: ProductVariantDTO, qty: number) => void;
  onSelectRelated: (product: ProductDTO) => void;
  onOpenShare: (product: ProductDTO, variant?: ProductVariantDTO) => void;
  onReviewSubmitted: () => void;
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
  const [activeImgIndex, setActiveImgIndex] = useState(0);
  const [selectedVariantId, setSelectedVariantId] = useState<number>(() => {
    if (initialSize) {
      const matched = product.variants.find(
        (v) => v.sizeLabel.toLowerCase() === initialSize.toLowerCase(),
      );
      if (matched) return matched.id;
    }
    return product.variants[0]?.id ?? 0;
  });
  const [quantity, setQuantity] = useState(1);
  const [copiedLink, setCopiedLink] = useState(false);
  const [pincodeInput, setPincodeInput] = useState('');
  const [pincodeResult, setPincodeResult] = useState<PincodeEstimate | null>(null);
  const [pincodeError, setPincodeError] = useState('');

  useEffect(() => {
    setActiveImgIndex(0);
    setQuantity(1);
    setCopiedLink(false);
    const matched = initialSize
      ? product.variants.find((v) => v.sizeLabel.toLowerCase() === initialSize.toLowerCase())
      : undefined;
    setSelectedVariantId(matched?.id ?? product.variants[0]?.id ?? 0);
  }, [product, initialSize]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  // Review state
  const [authorName, setAuthorName] = useState('');
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState('');
  const [submittingReview, setSubmittingReview] = useState(false);
  const [reviewMsg, setReviewMsg] = useState('');

  const selectedVariant =
    product.variants.find((v) => v.id === selectedVariantId) ?? product.variants[0];

  const relatedProducts = allProducts
    .filter((p) => p.id !== product.id)
    .sort((a, b) => {
      const aMatch = a.fragranceFamily === product.fragranceFamily ? 1 : 0;
      const bMatch = b.fragranceFamily === product.fragranceFamily ? 1 : 0;
      return bMatch - aMatch;
    })
    .slice(0, 3);

  const avgRating =
    product.reviews.length > 0
      ? (
          product.reviews.reduce((sum, r) => sum + r.rating, 0) / product.reviews.length
        ).toFixed(1)
      : '5.0';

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
  const whatsappShareHref = `https://wa.me/${whatsappNumber}?text=${encodeURIComponent(
    `Assalamu Alaikum, I am interested in ${product.name} (${selectedVariant?.sizeLabel ?? ''} - ${priceTxt}) from Al-Hafiz Perfume: ${shareUrl}`,
  )}`;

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

  return (
    <div
      className="fixed inset-0 z-50 bg-[#0B0E0D]/70 backdrop-blur-sm overflow-y-auto p-3 sm:p-6 flex items-start justify-center"
      role="dialog"
      aria-modal="true"
      onClick={onClose}
    >
      <div
        className="modal-enter bg-[#F9F6F0] border border-[#141715]/15 rounded-2xl max-w-5xl w-full my-4 overflow-hidden shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top bar inside modal */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#141715]/10 bg-[#FFFFFF]">
          <div className="text-xs text-[#141715]/60">
            {product.categoryName} · {product.fragranceFamily} · {product.intensity} Sillage
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close product details"
            className="p-2 rounded-lg text-[#141715]/70 hover:text-[#141715] hover:bg-[#141715]/5 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 sm:p-8 grid grid-cols-1 lg:grid-cols-12 gap-8">
          {/* Left Column: Image Gallery */}
          <div className="lg:col-span-6 space-y-3">
            <div className="aspect-[4/3] rounded-xl overflow-hidden bg-[#F1ECE1] border border-[#141715]/10">
              <img
                src={mainImageUrl}
                srcSet={getResponsiveSrcSet(mainImageUrl)}
                sizes="(max-width: 1024px) 100vw, 50vw"
                alt={product.name}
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
                    className={`w-16 h-16 rounded-lg overflow-hidden border-2 shrink-0 cursor-pointer ${
                      activeImgIndex === idx ? 'border-[#0B3B2B]' : 'border-transparent opacity-70'
                    }`}
                  >
                    <img
                      src={img.url}
                      srcSet={getResponsiveSrcSet(img.url)}
                      sizes="64px"
                      loading="lazy"
                      alt={img.altText || product.name}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  </button>
                ))}
              </div>
            )}

            {/* Olfactory Pyramid */}
            <div className="pt-4 border-t border-[#141715]/10 space-y-2.5 text-sm">
              <h4 className="font-display text-lg font-semibold text-[#141715]">
                Olfactory Architecture
              </h4>
              <div className="grid grid-cols-3 gap-3 text-xs">
                <div className="bg-[#FFFFFF] border border-[#141715]/8 rounded-lg p-3">
                  <div className="text-[#141715]/50 font-medium mb-1">Top Notes</div>
                  <div className="text-[#141715] leading-snug">{product.topNotes || 'Saffron, Dew'}</div>
                </div>
                <div className="bg-[#FFFFFF] border border-[#141715]/8 rounded-lg p-3">
                  <div className="text-[#141715]/50 font-medium mb-1">Heart Notes</div>
                  <div className="text-[#141715] leading-snug">{product.middleNotes || 'Damask Rose, Resin'}</div>
                </div>
                <div className="bg-[#FFFFFF] border border-[#141715]/8 rounded-lg p-3">
                  <div className="text-[#141715]/50 font-medium mb-1">Base Notes</div>
                  <div className="text-[#141715] leading-snug">{product.baseNotes || 'Aged Oud, Sandalwood'}</div>
                </div>
              </div>
            </div>
          </div>

          {/* Right Column: Contiguous Purchase Module */}
          <div className="lg:col-span-6 flex flex-col">
            <h2 className="font-display text-3xl sm:text-4xl font-semibold text-[#141715] leading-tight">
              {product.name}
            </h2>

            <div className="flex items-center gap-3 mt-2 text-xs text-[#141715]/70">
              <span className="inline-flex items-center gap-1 font-medium text-[#8E6923]">
                <Star className="w-3.5 h-3.5 fill-current" />
                {avgRating} ({product.reviews.length} reviews)
              </span>
              <span aria-hidden="true">·</span>
              <span>Alcohol-Free Concentrated Oil</span>
            </div>

            <p className="mt-4 text-sm text-[#141715]/80 leading-relaxed">{product.description}</p>

            {/* Size & Price Comparison Matrix */}
            <div className="mt-6">
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-semibold text-[#141715]/70">
                  Select Flacon Volume & Compare Value
                </span>
                {selectedVariant && (
                  <span className="text-xs text-[#0B3B2B] font-medium tabular-nums">
                    {selectedVariant.stockQuantity > 5
                      ? `${selectedVariant.stockQuantity} in stock`
                      : selectedVariant.stockQuantity > 0
                      ? `Only ${selectedVariant.stockQuantity} left`
                      : 'Out of stock'}
                  </span>
                )}
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {product.variants.map((variant) => {
                  const active = selectedVariant?.id === variant.id;
                  const mlMatch = variant.sizeLabel.match(/(\d+)\s*ml/i);
                  const mlVal = mlMatch ? Number(mlMatch[1]) : null;
                  const perMl = mlVal ? Math.round(variant.price / mlVal) : null;
                  return (
                    <button
                      key={variant.id}
                      type="button"
                      disabled={variant.stockQuantity <= 0}
                      onClick={() => setSelectedVariantId(variant.id)}
                      className={`p-3 rounded-xl border text-left transition-all cursor-pointer tabular-nums ${
                        active
                          ? 'bg-[#0B3B2B] text-[#F9F6F0] border-[#0B3B2B] shadow-sm'
                          : 'bg-[#FFFFFF] text-[#141715] border-[#141715]/15 hover:border-[#0B3B2B]'
                      } ${variant.stockQuantity <= 0 ? 'opacity-40 cursor-not-allowed' : ''}`}
                    >
                      <div className="text-xs font-semibold">{variant.sizeLabel}</div>
                      <div className="text-sm font-bold mt-0.5">{formatINR(variant.price)}</div>
                      {perMl && (
                        <div
                          className={`text-[11px] mt-0.5 ${
                            active ? 'text-[#F9F6F0]/75' : 'text-[#141715]/50'
                          }`}
                        >
                          {formatINR(perMl)}/ml
                        </div>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Quantity + Primary Buy CTA */}
            <div className="mt-6 flex flex-wrap items-center gap-3">
              <div className="flex items-center border border-[#141715]/15 rounded-lg bg-[#FFFFFF] h-11">
                <button
                  type="button"
                  onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                  className="px-3.5 h-full text-sm font-semibold hover:bg-[#141715]/5 cursor-pointer"
                >
                  −
                </button>
                <span className="px-3 text-sm font-semibold tabular-nums">{quantity}</span>
                <button
                  type="button"
                  onClick={() =>
                    setQuantity((q) =>
                      Math.min(selectedVariant?.stockQuantity || 10, q + 1),
                    )
                  }
                  className="px-3.5 h-full text-sm font-semibold hover:bg-[#141715]/5 cursor-pointer"
                >
                  +
                </button>
              </div>

              <button
                type="button"
                disabled={!selectedVariant || selectedVariant.stockQuantity <= 0}
                onClick={() => {
                  if (selectedVariant) {
                    onAddToCart(product, selectedVariant, quantity);
                    onClose();
                  }
                }}
                className="flex-1 min-w-[200px] h-11 inline-flex items-center justify-center gap-2 px-6 bg-[#0B3B2B] text-[#F9F6F0] text-sm font-semibold rounded-lg hover:bg-[#092A20] disabled:opacity-40 transition-colors cursor-pointer tabular-nums"
              >
                <ShoppingBag className="w-4 h-4" />
                <span>
                  Add to Bag · {selectedVariant ? formatINR(selectedVariant.price * quantity) : ''}
                </span>
              </button>
            </div>

            {/* Share Controls */}
            <div className="mt-4 flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={() => onOpenShare(product, selectedVariant)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-[#FFFFFF] border border-[#141715]/15 rounded-lg hover:border-[#0B3B2B] text-[#141715] cursor-pointer whitespace-nowrap shrink-0"
              >
                <Share2 className="w-3.5 h-3.5 text-[#8E6923]" />
                <span>Share Flacon</span>
              </button>
              {whatsappNumber.replace(/\D/g, '') && (
                <a
                  href={whatsappShareHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-[#FFFFFF] border border-[#141715]/15 rounded-lg hover:border-[#0B3B2B] text-[#141715] whitespace-nowrap shrink-0"
                >
                  <MessageCircle className="w-3.5 h-3.5 text-[#0B3B2B]" />
                  <span>Order on WhatsApp</span>
                </a>
              )}
              <button
                type="button"
                onClick={handleCopyShare}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-[#FFFFFF] border border-[#141715]/15 rounded-lg hover:border-[#0B3B2B] text-[#141715] cursor-pointer whitespace-nowrap shrink-0"
              >
                {copiedLink ? <Check className="w-3.5 h-3.5 text-[#0B3B2B]" /> : <Share2 className="w-3.5 h-3.5" />}
                <span>{copiedLink ? 'Link Copied' : 'Quick Copy Link'}</span>
              </button>
            </div>

            {/* Pincode Delivery Estimator */}
            <div className="mt-4 pt-4 border-t border-[#141715]/10">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#141715]/75">
                  <Truck className="w-3.5 h-3.5 text-[#0B3B2B]" />
                  <span>Check Delivery:</span>
                </span>
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  value={pincodeInput}
                  onChange={(e) => {
                    const digits = e.target.value.replace(/\D/g, '').slice(0, 6);
                    setPincodeInput(digits);
                    setPincodeError('');
                    if (digits.length < 6) setPincodeResult(null);
                  }}
                  placeholder="Enter 6-digit pincode"
                  className="w-36 px-3 py-1.5 text-xs rounded-lg border border-[#141715]/15 bg-[#FFFFFF] tabular-nums focus:outline-none focus:border-[#0B3B2B]"
                />
                <button
                  type="button"
                  onClick={() => {
                    const res = estimateDeliveryByPincode(pincodeInput, new Date(), deliverySettings);
                    if (!res) {
                      setPincodeResult(null);
                      setPincodeError('Enter a valid 6-digit Indian pincode.');
                    } else {
                      setPincodeError('');
                      setPincodeResult(res);
                    }
                  }}
                  className="px-3 py-1.5 text-xs font-semibold rounded-lg bg-[#141715] text-[#F9F6F0] hover:bg-[#0B3B2B] cursor-pointer"
                >
                  Check
                </button>
              </div>
              {pincodeError && <p className="mt-1.5 text-[11px] text-[#991B1B]">{pincodeError}</p>}
              {pincodeResult && (
                <p className="mt-1.5 text-xs text-[#0B3B2B]">
                  Estimated delivery (not a guarantee): <strong>{pincodeResult.estimatedDateRange}</strong> ({pincodeResult.estimatedDays} · {pincodeResult.region}).
                </p>
              )}
            </div>

            {/* Frequently Bought Together / Related Attars */}
            {relatedProducts.length > 0 && (
              <div className="mt-8 pt-6 border-t border-[#141715]/10">
                <h4 className="text-xs font-semibold text-[#141715]/70 mb-3">
                  Frequently Layered & Paired Together
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  {relatedProducts.map((rel) => {
                    const relVar = rel.variants[0];
                    return (
                      <div
                        key={rel.id}
                        className="bg-[#FFFFFF] border border-[#141715]/10 rounded-lg p-2.5 flex flex-col justify-between"
                      >
                        <button
                          type="button"
                          onClick={() => onSelectRelated(rel)}
                          className="text-left cursor-pointer"
                        >
                          <div className="text-xs font-semibold text-[#141715] line-clamp-1 hover:text-[#0B3B2B]">
                            {rel.name}
                          </div>
                          <div className="text-[11px] text-[#141715]/55 mt-0.5 tabular-nums">
                            {relVar ? `${relVar.sizeLabel} · ${formatINR(relVar.price)}` : ''}
                          </div>
                        </button>
                        {relVar && (
                          <button
                            type="button"
                            onClick={() => onAddToCart(rel, relVar, 1)}
                            className="mt-2 text-[11px] font-semibold text-[#0B3B2B] hover:underline text-left cursor-pointer"
                          >
                            + Add Pairing
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Customer Reviews Section */}
        <div className="px-6 sm:px-8 py-6 bg-[#FFFFFF] border-t border-[#141715]/10 grid grid-cols-1 lg:grid-cols-12 gap-8">
          <div className="lg:col-span-7 space-y-4">
            <h4 className="font-display text-2xl font-semibold text-[#141715]">
              Collector Impressions
            </h4>
            {product.reviews.length === 0 ? (
              <p className="text-sm text-[#141715]/60">
                Be the first to share your experience with {product.name}.
              </p>
            ) : (
              <div className="space-y-3">
                {product.reviews.map((rev) => (
                  <div
                    key={rev.id}
                    className="p-4 rounded-xl bg-[#F9F6F0] border border-[#141715]/8"
                  >
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-[#141715]">{rev.authorName}</span>
                      <span className="text-[#8E6923] font-medium tabular-nums">
                        {'★'.repeat(rev.rating)}
                      </span>
                    </div>
                    <p className="text-sm text-[#141715]/80 mt-1.5 leading-relaxed">
                      {rev.comment}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>

          <form onSubmit={handleReviewSubmit} className="lg:col-span-5 space-y-3">
            <h4 className="text-sm font-semibold text-[#141715]">Leave a Review</h4>
            <input
              type="text"
              placeholder="Your Name & City (e.g., Imran, Surat)"
              value={authorName}
              onChange={(e) => setAuthorName(e.target.value)}
              required
              className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-[#141715]/15 bg-[#F9F6F0] focus:outline-none focus:border-[#0B3B2B]"
            />
            <div className="flex items-center gap-2 text-xs text-[#141715]/70">
              <span>Rating:</span>
              {[1, 2, 3, 4, 5].map((n) => (
                <button
                  key={n}
                  type="button"
                  onClick={() => setRating(n)}
                  className={`px-2 py-1 rounded border cursor-pointer ${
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
              placeholder="Share longevity, projection, and scent impressions..."
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              required
              className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-[#141715]/15 bg-[#F9F6F0] focus:outline-none focus:border-[#0B3B2B]"
            />
            <button
              type="submit"
              disabled={submittingReview}
              className="px-4 py-2 text-xs font-semibold bg-[#141715] text-[#F9F6F0] rounded-lg hover:bg-[#0B3B2B] cursor-pointer disabled:opacity-50"
            >
              {submittingReview ? 'Publishing...' : 'Publish Review'}
            </button>
            {reviewMsg && <p className="text-xs text-[#0B3B2B] font-medium">{reviewMsg}</p>}
          </form>
        </div>
      </div>
    </div>
  );
}
