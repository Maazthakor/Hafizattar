import { useMemo, useRef, useState } from 'react';
import { Compass, ShoppingBag, X } from 'lucide-react';
import { formatINR } from '../lib/imageUtils';
import { useFocusTrap } from '../lib/useFocusTrap';
import type { ProductDTO, ProductVariantDTO } from '../types/store';
import { PRODUCT_PLACEHOLDER } from '../lib/placeholder';

interface FragranceFinderModalProps {
  products: ProductDTO[];
  onClose: () => void;
  onAddToCart: (
    product: ProductDTO,
    variant: ProductVariantDTO,
    qty: number,
    sourceEl?: HTMLElement | null,
  ) => void;
  onOpenDetail: (product: ProductDTO) => void;
}

const MOODS = [
  { id: 'woody', label: 'Rich Oud & Aged Woods', families: ['Oud', 'Woody'] },
  { id: 'musky', label: 'Clean White & Deep Black Musk', families: ['White Musk', 'Black Musk'] },
  { id: 'floral', label: 'Taif Rose & Botanical Florals', families: ['Rose', 'Floral'] },
  { id: 'sweet', label: 'Warm Saffron & Golden Amber', families: ['Amber'] },
  { id: 'fresh', label: 'Crisp Monsoon Mitti & Citrus', families: ['Fresh'] },
];

const OCCASIONS = [
  { id: 'daily', label: 'Daily & Prayer', preferIntensity: ['Mild', 'Balanced'], keywords: ['clean', 'white', 'soft', 'calm', 'daily', 'prayer', 'sandal', 'fresh'] },
  { id: 'office', label: 'Office & Daytime', preferIntensity: ['Mild', 'Balanced'], keywords: ['musk', 'fresh', 'neroli', 'mitti', 'sandal', 'rose', 'soft'] },
  { id: 'evening', label: 'Weddings & Evenings', preferIntensity: ['Intense', 'Balanced'], keywords: ['oud', 'amber', 'saffron', 'black', 'nocturnal', 'royal', 'intense'] },
  { id: 'gifting', label: 'Luxury Gifting', preferIntensity: ['Balanced', 'Intense'], keywords: ['coffret', 'gift', 'velvet', 'royal', 'discovery', 'set'] },
];

const BUDGETS = [
  { id: 'any', label: 'Any Budget', max: Infinity },
  { id: 'under-1000', label: 'Under ₹1,000', max: 1000 },
  { id: '1000-2500', label: '₹1,000 – ₹2,500', max: 2500 },
  { id: 'reserve', label: 'Collector Reserve (₹2,500+)', max: Infinity },
];

export function FragranceFinderModal({
  products,
  onClose,
  onAddToCart,
  onOpenDetail,
}: FragranceFinderModalProps) {
  const dialogRef = useRef<HTMLDivElement>(null);
  useFocusTrap(dialogRef, true, onClose);
  const [selectedMood, setSelectedMood] = useState<string>('woody');
  const [selectedOccasion, setSelectedOccasion] = useState<string>('evening');
  const [selectedBudget, setSelectedBudget] = useState<string>('any');

  const recommendations = useMemo(() => {
    const moodObj = MOODS.find((m) => m.id === selectedMood);
    const occasionObj = OCCASIONS.find((o) => o.id === selectedOccasion);
    const budgetObj = BUDGETS.find((b) => b.id === selectedBudget);
    const families = moodObj?.families ?? [];
    const maxScore = 13;

    return [...products]
      .map((p) => {
        let score = 0;
        const reasons: string[] = [];
        const hay = `${p.name} ${p.description} ${p.topNotes} ${p.middleNotes} ${p.baseNotes} ${p.categoryName}`.toLowerCase();
        const entryPrice = p.variants[0]?.price ?? 0;

        if (families.includes(p.fragranceFamily)) {
          score += 5;
          reasons.push(`${p.fragranceFamily} family`);
        }

        if (occasionObj) {
          if (selectedOccasion === 'gifting' && (p.isGiftSet || p.categoryName === 'Gift Sets')) {
            score += 4;
            reasons.push('Gift-ready presentation');
          } else if (occasionObj.preferIntensity.includes(p.intensity)) {
            score += 2;
            reasons.push(`${p.intensity} wear`);
          }
          if (occasionObj.keywords.some((kw) => hay.includes(kw))) {
            score += 2;
          }
        }

        if (budgetObj) {
          if (selectedBudget === 'any') {
            score += 2;
          } else if (selectedBudget === 'reserve' && entryPrice >= 1000) {
            score += 2;
          } else if (selectedBudget !== 'reserve' && entryPrice > 0 && entryPrice <= budgetObj.max) {
            score += 2;
            reasons.push(`From ${formatINR(entryPrice)}`);
          }
        }

        if (p.isBestSeller) score += 1;

        const matchPct = Math.min(98, Math.max(62, Math.round((score / maxScore) * 100)));
        return {
          product: p,
          score,
          matchPct,
          reason: reasons.slice(0, 2).join(' · ') || `${p.fragranceFamily} · ${p.intensity}`,
        };
      })
      .sort((a, b) => b.score - a.score)
      .slice(0, 3);
  }, [products, selectedMood, selectedOccasion, selectedBudget]);

  return (
    <div
      className="fixed inset-0 z-50 bg-[#0B0E0D]/70 backdrop-blur-sm overflow-y-auto p-4 flex items-center justify-center"
      role="dialog"
      aria-modal="true"
      aria-labelledby="finder-modal-title"
      onClick={onClose}
    >
      <div
        ref={dialogRef}
        tabIndex={-1}
        className="modal-enter bg-[#F9F6F0] border border-[#141715]/15 rounded-2xl max-w-3xl w-full max-h-[90vh] overflow-y-auto shadow-2xl outline-none"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="bg-[#0B3B2B] text-[#F9F6F0] px-6 py-5 flex items-center justify-between sticky top-0 z-10">
          <div className="flex items-center gap-3">
            <Compass className="w-5 h-5 text-[#D4AF63]" />
            <div>
              <h2 id="finder-modal-title" className="font-display text-2xl font-semibold">
                Smart Attar Finder
              </h2>
              <p className="text-xs text-[#F9F6F0]/75">
                Personalized scent matching by notes, occasion, and budget
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Fragrance Finder"
            className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-lg text-[#F9F6F0]/80 hover:text-[#FFFFFF] hover:bg-white/10 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-5">
          <div>
            <h3 className="text-xs font-semibold text-[#141715]/70 mb-2">
              1. Which scent world draws you most?
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {MOODS.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setSelectedMood(m.id)}
                  className={`px-4 py-2.5 text-left text-sm font-medium rounded-xl border transition-colors cursor-pointer ${
                    selectedMood === m.id
                      ? 'bg-[#0B3B2B] text-[#F9F6F0] border-[#0B3B2B]'
                      : 'bg-[#FFFFFF] text-[#141715] border-[#141715]/12 hover:border-[#0B3B2B]'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <h3 className="text-xs font-semibold text-[#141715]/70 mb-2">
                2. Occasion
              </h3>
              <div className="grid grid-cols-2 gap-2">
                {OCCASIONS.map((o) => (
                  <button
                    key={o.id}
                    type="button"
                    onClick={() => setSelectedOccasion(o.id)}
                    className={`px-3 py-2 text-left text-xs font-medium rounded-xl border transition-colors cursor-pointer ${
                      selectedOccasion === o.id
                        ? 'bg-[#141715] text-[#F9F6F0] border-[#141715]'
                        : 'bg-[#FFFFFF] text-[#141715] border-[#141715]/12 hover:border-[#141715]'
                    }`}
                  >
                    {o.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <h3 className="text-xs font-semibold text-[#141715]/70 mb-2">
                3. Starting Budget
              </h3>
              <div className="grid grid-cols-2 gap-2">
                {BUDGETS.map((b) => (
                  <button
                    key={b.id}
                    type="button"
                    onClick={() => setSelectedBudget(b.id)}
                    className={`px-3 py-2 text-left text-xs font-medium rounded-xl border transition-colors cursor-pointer ${
                      selectedBudget === b.id
                        ? 'bg-[#8E6923] text-[#F9F6F0] border-[#8E6923]'
                        : 'bg-[#FFFFFF] text-[#141715] border-[#141715]/12 hover:border-[#8E6923]'
                    }`}
                  >
                    {b.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="pt-4 border-t border-[#141715]/10">
            <h3 className="font-display text-xl font-semibold text-[#141715] mb-3">
              Your Top Matches
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              {recommendations.map(({ product, matchPct, reason }) => {
                const variant = product.variants[0];
                return (
                  <div
                    key={product.id}
                    className="bg-[#FFFFFF] border border-[#141715]/10 rounded-xl overflow-hidden flex flex-col"
                  >
                    <div className="aspect-[4/3] bg-[#F1ECE1] relative">
                      <img
                        src={product.images[0]?.url || PRODUCT_PLACEHOLDER}
                        alt={product.name}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <div className="p-3.5 flex-1 flex flex-col">
                      <div className="flex items-center justify-between gap-2 text-[11px] text-[#0B3B2B] font-semibold">
                        <span className="truncate text-[#141715]/60 font-normal">{reason}</span>
                        <span className="shrink-0 tabular-nums">{matchPct}% match</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          onOpenDetail(product);
                        }}
                        className="font-display text-lg font-semibold text-[#141715] text-left hover:text-[#0B3B2B] mt-0.5 cursor-pointer"
                      >
                        {product.name}
                      </button>
                      <p className="text-xs text-[#141715]/65 mt-1 line-clamp-2">
                        {product.topNotes} · {product.baseNotes}
                      </p>
                      {variant && (
                        <button
                          type="button"
                          onClick={(e) => onAddToCart(product, variant, 1, e.currentTarget)}
                          className="mt-auto w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold bg-[#0B3B2B] text-[#F9F6F0] rounded-lg hover:bg-[#092A20] transition-transform active:scale-95 cursor-pointer tabular-nums mt-3"
                        >
                          <ShoppingBag className="w-3.5 h-3.5" />
                          <span>Try {variant.sizeLabel} · {formatINR(variant.price)}</span>
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
