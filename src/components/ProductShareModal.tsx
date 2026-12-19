import { useEffect, useState } from 'react';
import { Check, Copy, Link2, MessageCircle, Share2, X } from 'lucide-react';
import { formatINR } from '../lib/imageUtils';
import type { ProductDTO, ProductVariantDTO } from '../types/store';

interface ProductShareModalProps {
  product: ProductDTO;
  initialVariant?: ProductVariantDTO;
  shopName: string;
  whatsappNumber: string;
  onClose: () => void;
}

async function copyTextToClipboard(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fall through to execCommand fallback
  }

  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    textarea.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}

export function ProductShareModal({
  product,
  initialVariant,
  shopName,
  whatsappNumber,
  onClose,
}: ProductShareModalProps) {
  const [selectedVariantId, setSelectedVariantId] = useState<number>(
    initialVariant?.id ?? product.variants[0]?.id ?? 0,
  );
  const [imgError, setImgError] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [copiedMessage, setCopiedMessage] = useState(false);
  const [copyError, setCopyError] = useState('');

  useEffect(() => {
    setSelectedVariantId(initialVariant?.id ?? product.variants[0]?.id ?? 0);
    setImgError(false);
    setCopiedLink(false);
    setCopiedMessage(false);
    setCopyError('');
  }, [product, initialVariant]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const selectedVariant =
    product.variants.find((v) => v.id === selectedVariantId) ?? product.variants[0];

  const primaryImage = product.images[0]?.url ?? '';
  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  const sizeQuery = selectedVariant
    ? `&size=${encodeURIComponent(selectedVariant.sizeLabel)}`
    : '';
  const shareUrl = `${origin}/?product=${encodeURIComponent(product.slug)}${sizeQuery}`;

  const priceDisplay = selectedVariant ? formatINR(selectedVariant.price) : '';
  const sizeDisplay = selectedVariant?.sizeLabel ?? '';
  const notesSummary = [product.topNotes, product.baseNotes].filter(Boolean).join(' · ');

  const friendShareText = [
    `Discover ${product.name} from ${shopName}`,
    sizeDisplay && priceDisplay ? `${sizeDisplay} Flacon · ${priceDisplay}` : '',
    notesSummary ? `Notes: ${notesSummary}` : '',
    shareUrl,
  ]
    .filter(Boolean)
    .join('\n');

  const conciergeShareText = `Assalamu Alaikum ${shopName}, I would like to inquire about ${product.name}${
    sizeDisplay ? ` (${sizeDisplay}${priceDisplay ? ` · ${priceDisplay}` : ''})` : ''
  }.\n${shareUrl}`;

  const cleanWhatsappDigits = whatsappNumber.replace(/[^\d]/g, '');
  const whatsappFriendHref = `https://wa.me/?text=${encodeURIComponent(friendShareText)}`;
  const whatsappStoreHref = `https://wa.me/${cleanWhatsappDigits}?text=${encodeURIComponent(
    conciergeShareText,
  )}`;

  const handleCopyLink = async () => {
    setCopyError('');
    const ok = await copyTextToClipboard(shareUrl);
    if (ok) {
      setCopiedLink(true);
      setCopiedMessage(false);
      setTimeout(() => setCopiedLink(false), 2200);
    } else {
      setCopyError('Select and copy the link manually from the field above.');
    }
  };

  const handleCopyMessage = async () => {
    setCopyError('');
    const ok = await copyTextToClipboard(friendShareText);
    if (ok) {
      setCopiedMessage(true);
      setCopiedLink(false);
      setTimeout(() => setCopiedMessage(false), 2200);
    } else {
      setCopyError('Unable to copy automatically in this browser.');
    }
  };

  return (
    <div
      className="fixed inset-0 z-[60] bg-[#0B0E0D]/70 backdrop-blur-sm overflow-y-auto p-4 flex items-center justify-center"
      role="dialog"
      aria-modal="true"
      aria-labelledby="share-modal-title"
      onClick={onClose}
    >
      <div
        className="bg-[#F9F6F0] border border-[#141715]/15 rounded-2xl max-w-lg w-full overflow-hidden shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div className="flex items-center justify-between px-6 py-4 bg-[#FFFFFF] border-b border-[#141715]/10">
          <div className="flex items-center gap-2 text-[#141715]">
            <Share2 className="w-4 h-4 text-[#8E6923]" />
            <h2 id="share-modal-title" className="font-display text-xl font-semibold">
              Share Attar Flacon
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close share dialog"
            className="p-2 rounded-lg text-[#141715]/70 hover:text-[#141715] hover:bg-[#141715]/5 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-5">
          {/* Flacon Preview Card */}
          <div className="flex items-start gap-4 bg-[#FFFFFF] border border-[#141715]/10 rounded-xl p-4">
            <div className="w-20 h-20 rounded-lg overflow-hidden bg-[#F1ECE1] border border-[#141715]/10 shrink-0">
              {!imgError && primaryImage ? (
                <img
                  src={primaryImage}
                  alt={product.name}
                  referrerPolicy="no-referrer"
                  onError={() => setImgError(true)}
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="w-full h-full flex items-center justify-center bg-gradient-to-br from-[#0B3B2B] to-[#141715] text-[#D4AF63] font-display text-sm font-semibold text-center p-2">
                  {product.name}
                </div>
              )}
            </div>

            <div className="min-w-0 flex-1">
              <div className="text-xs text-[#141715]/55 truncate">
                {product.categoryName} · {product.fragranceFamily} · {product.intensity}
              </div>
              <h3 className="font-display text-2xl font-semibold text-[#141715] leading-tight mt-0.5">
                {product.name}
              </h3>
              {notesSummary && (
                <p className="text-xs text-[#141715]/65 mt-1 line-clamp-2">
                  Notes: {notesSummary}
                </p>
              )}
              {selectedVariant && (
                <div className="mt-2 text-sm font-semibold text-[#0B3B2B] tabular-nums">
                  {selectedVariant.sizeLabel} Flacon · {formatINR(selectedVariant.price)}
                </div>
              )}
            </div>
          </div>

          {/* Flacon Volume Selector */}
          {product.variants.length > 0 && (
            <div>
              <div className="text-xs font-semibold text-[#141715]/70 mb-2">
                Include Flacon Volume in Shared Link
              </div>
              <div className="flex flex-wrap gap-2">
                {product.variants.map((variant) => {
                  const active = selectedVariant?.id === variant.id;
                  return (
                    <button
                      key={variant.id}
                      type="button"
                      onClick={() => {
                        setSelectedVariantId(variant.id);
                        setCopiedLink(false);
                        setCopiedMessage(false);
                      }}
                      className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 tabular-nums cursor-pointer ${
                        active
                          ? 'bg-[#0B3B2B] text-[#F9F6F0] border-[#0B3B2B]'
                          : 'bg-[#FFFFFF] text-[#141715]/80 border-[#141715]/15 hover:border-[#0B3B2B]'
                      }`}
                    >
                      {variant.sizeLabel} · {formatINR(variant.price)}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Quick-Copy Direct Link */}
          <div className="space-y-2">
            <label
              htmlFor="flacon-share-url"
              className="block text-xs font-semibold text-[#141715]/70"
            >
              Direct Flacon Link
            </label>
            <div className="flex items-stretch gap-2">
              <div className="flex-1 min-w-0 flex items-center gap-2 px-3 py-2.5 rounded-lg bg-[#FFFFFF] border border-[#141715]/15">
                <Link2 className="w-4 h-4 text-[#141715]/45 shrink-0" />
                <input
                  id="flacon-share-url"
                  type="text"
                  readOnly
                  value={shareUrl}
                  onFocus={(e) => e.currentTarget.select()}
                  className="w-full bg-transparent text-xs font-mono text-[#141715]/85 focus:outline-none truncate"
                />
              </div>
              <button
                type="button"
                onClick={handleCopyLink}
                className={`inline-flex items-center justify-center gap-1.5 px-4 py-2.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer min-h-[42px] ${
                  copiedLink
                    ? 'bg-[#0B3B2B] text-[#F9F6F0]'
                    : 'bg-[#141715] text-[#F9F6F0] hover:bg-[#0B3B2B]'
                }`}
              >
                {copiedLink ? (
                  <>
                    <Check className="w-3.5 h-3.5" />
                    <span>Copied</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    <span>Copy Link</span>
                  </>
                )}
              </button>
            </div>
            {copyError && <p className="text-xs text-[#991B1B]">{copyError}</p>}
          </div>

          {/* Direct WhatsApp Share Actions */}
          <div className="pt-2 border-t border-[#141715]/10 space-y-2.5">
            <div className="text-xs font-semibold text-[#141715]/70">
              Share via WhatsApp
            </div>

            <a
              href={whatsappFriendHref}
              target="_blank"
              rel="noopener noreferrer"
              className="w-full h-11 inline-flex items-center justify-center gap-2 px-5 bg-[#0B3B2B] text-[#F9F6F0] text-sm font-semibold rounded-xl hover:bg-[#092A20] transition-colors whitespace-nowrap"
            >
              <MessageCircle className="w-4 h-4 text-[#D4AF63]" />
              <span>Share Flacon on WhatsApp</span>
            </a>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <a
                href={whatsappStoreHref}
                target="_blank"
                rel="noopener noreferrer"
                className="h-10 inline-flex items-center justify-center gap-1.5 px-4 bg-[#FFFFFF] border border-[#141715]/15 rounded-xl text-xs font-semibold text-[#141715] hover:border-[#0B3B2B] transition-colors whitespace-nowrap"
              >
                <MessageCircle className="w-3.5 h-3.5 text-[#0B3B2B]" />
                <span>Ask Boutique on WhatsApp</span>
              </a>

              <button
                type="button"
                onClick={handleCopyMessage}
                className="h-10 inline-flex items-center justify-center gap-1.5 px-4 bg-[#FFFFFF] border border-[#141715]/15 rounded-xl text-xs font-semibold text-[#141715] hover:border-[#0B3B2B] transition-colors whitespace-nowrap cursor-pointer"
              >
                {copiedMessage ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-[#0B3B2B]" />
                    <span>Message Copied</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5 text-[#8E6923]" />
                    <span>Copy Invite Note</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
