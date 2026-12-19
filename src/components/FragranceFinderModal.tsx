import { useEffect, useMemo, useState } from 'react';
import { Compass, ShoppingBag, X } from 'lucide-react';
import { formatINR } from '../lib/imageUtils';
import type { ProductDTO, ProductVariantDTO } from '../types/store';

interface FragranceFinderModalProps {
  products: ProductDTO[];
  onClose: () => void;
  onAddToCart: (product: ProductDTO, variant: ProductVariantDTO, qty: number) => void;
  onOpenDetail: (product: ProductDTO) => void;
}

const MOODS = [
  { id: 'woody', label: 'Rich Oud & Aged Woods', families: ['Oud', 'Woody'] },
  { id: 'musky', label: 'Clean White & Deep Black Musk', families: ['White Musk', 'Black Musk'] },
  { id: 'floral', label: 'Taif Rose & Botanical Florals', families: ['Rose', 'Floral'] },
  { id: 'sweet', label: 'Warm Saffron & Golden Amber', families: ['Amber'] },
  { id: 'fresh', label: 'Crisp Monsoon Mitti & Citrus', families: ['Fresh'] },
];

const STRENGTHS = [
  { id: 'Mild', label: 'Mild & Skin-Close (Office / Daily Prayer)' },
  { id: 'Balanced', label: 'Balanced All-Day Projection' },
  { id: 'Intense', label: 'Bold & Long-Lasting (Evening / Weddings)' },
];

export function FragranceFinderModal({
  products,
  onClose,
  onAddToCart,
  onOpenDetail,
}: FragranceFinderModalProps) {
  const [selectedMood, setSelectedMood] = useState<string>('woody');
  const [selectedStrength, setSelectedStrength] = useState<string>('Balanced');

  const recommendations = useMemo(() => {
    const moodObj = MOODS.find((m) => m.id === selectedMood);
    const families = moodObj?.families ?? [];

    return [...products]
      .map((p) => {
        let score = 0;
        if (families.includes(p.fragranceFamily)) score += 5;
        if (p.intensity === selectedStrength) score += 3;
        if (p.isBestSeller) score += 1;
        return { product: p, score };
      })
      .sort((a, b) => b.score - a.score)
      .slice(0, 3);
  }, [products, selectedMood, selectedStrength]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  return (
    <div
      className="fixed inset-0 z-50 bg-[#0B0E0D]/70 backdrop-blur-sm overflow-y-auto p-4 flex items-center justify-center"
      role="dialog"
      aria-modal="true"
      onClick={onClose}
    >
      <div
        className="modal-enter bg-[#F9F6F0] border border-[#141715]/15 rounded-2xl max-w-3xl w-full overflow-hidden shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="bg-[#0B3B2B] text-[#F9F6F0] px-6 py-5 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <Compass className="w-5 h-5 text-[#D4AF63]" />
            <div>
              <h2 className="font-display text-2xl font-semibold">Attar Fragrance Finder</h2>
              <p className="text-xs text-[#F9F6F0]/75">
                Match your preferred scent character and strength in two clicks
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Fragrance Finder"
            className="p-2 rounded-lg text-[#F9F6F0]/80 hover:text-[#FFFFFF] hover:bg-white/10 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-6">
          <div>
            <h3 className="text-xs font-semibold text-[#141715]/70 mb-2.5">
              1. Which scent world draws you most?
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {MOODS.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setSelectedMood(m.id)}
                  className={`px-4 py-3 text-left text-sm font-medium rounded-xl border transition-colors cursor-pointer ${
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

          <div>
            <h3 className="text-xs font-semibold text-[#141715]/70 mb-2.5">
              2. Preferred projection & longevity
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              {STRENGTHS.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => setSelectedStrength(s.id)}
                  className={`px-3.5 py-2.5 text-left text-xs font-medium rounded-xl border transition-colors cursor-pointer ${
                    selectedStrength === s.id
                      ? 'bg-[#141715] text-[#F9F6F0] border-[#141715]'
                      : 'bg-[#FFFFFF] text-[#141715] border-[#141715]/12 hover:border-[#141715]'
                  }`}
                >
                  {s.label}
                </button>
              ))}
            </div>
          </div>

          <div className="pt-4 border-t border-[#141715]/10">
            <h3 className="font-display text-xl font-semibold text-[#141715] mb-3">
              Your Curated Attar Matches
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              {recommendations.map(({ product }) => {
                const variant = product.variants[1] ?? product.variants[0];
                return (
                  <div
                    key={product.id}
                    className="bg-[#FFFFFF] border border-[#141715]/10 rounded-xl overflow-hidden flex flex-col"
                  >
                    <div className="aspect-[4/3] bg-[#F1ECE1]">
                      <img
                        src={product.images[0]?.url}
                        alt={product.name}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <div className="p-3.5 flex-1 flex flex-col">
                      <div className="text-[11px] text-[#141715]/55">
                        {product.fragranceFamily} · {product.intensity}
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
                          onClick={() => onAddToCart(product, variant, 1)}
                          className="mt-auto pt-3 w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold bg-[#0B3B2B] text-[#F9F6F0] rounded-lg hover:bg-[#092A20] cursor-pointer tabular-nums mt-3"
                        >
                          <ShoppingBag className="w-3.5 h-3.5" />
                          <span>Add {variant.sizeLabel} · {formatINR(variant.price)}</span>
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
