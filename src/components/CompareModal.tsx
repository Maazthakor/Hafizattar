import { useRef } from 'react';
import { ShoppingBag, X } from 'lucide-react';
import { formatINR } from '../lib/imageUtils';
import { useFocusTrap } from '../lib/useFocusTrap';
import type { ProductDTO, ProductVariantDTO } from '../types/store';

interface CompareModalProps {
  products: ProductDTO[];
  onClose: () => void;
  onRemove: (productId: number) => void;
  onAddToCart: (
    product: ProductDTO,
    variant: ProductVariantDTO,
    qty: number,
    sourceEl?: HTMLElement | null,
  ) => void;
}

export function CompareModal({ products, onClose, onRemove, onAddToCart }: CompareModalProps) {
  const dialogRef = useRef<HTMLDivElement>(null);
  useFocusTrap(dialogRef, true, onClose);

  return (
    <div
      className="fixed inset-0 z-50 bg-[#0B0E0D]/70 backdrop-blur-sm overflow-y-auto p-4 flex items-center justify-center"
      role="dialog"
      aria-modal="true"
      aria-labelledby="compare-modal-title"
      onClick={onClose}
    >
      <div
        ref={dialogRef}
        tabIndex={-1}
        className="modal-enter bg-[#F9F6F0] border border-[#141715]/15 rounded-2xl max-w-4xl w-full overflow-hidden shadow-2xl outline-none"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-6 py-4 bg-[#FFFFFF] border-b border-[#141715]/10 flex items-center justify-between">
          <div>
            <h2 id="compare-modal-title" className="font-display text-2xl font-semibold text-[#141715]">
              Fragrance & Size Comparison
            </h2>
            <p className="text-xs text-[#141715]/60">
              Compare scent pyramids, strength, and bottle volumes side by side
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close comparison"
            className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-lg text-[#141715]/70 hover:bg-[#141715]/5 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 overflow-x-auto">
          {products.length === 0 ? (
            <p className="text-sm text-[#141715]/65 text-center py-8">
              Select the compare icon on 2 or 3 attars to compare them here.
            </p>
          ) : (
            <table className="w-full text-left border-collapse min-w-[540px]">
              <thead>
                <tr className="border-b border-[#141715]/10">
                  <th className="py-3 pr-4 text-xs font-semibold text-[#141715]/55 w-32">Attar</th>
                  {products.map((p) => (
                    <th key={p.id} className="py-3 px-3 align-top">
                      <div className="flex items-start justify-between gap-2">
                        <span className="font-display text-lg font-semibold text-[#141715]">
                          {p.name}
                        </span>
                        <button
                          type="button"
                          onClick={() => onRemove(p.id)}
                          className="text-xs text-[#141715]/45 hover:text-[#141715] cursor-pointer"
                        >
                          Remove
                        </button>
                      </div>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#141715]/8 text-sm">
                <tr>
                  <td className="py-3 pr-4 text-xs font-semibold text-[#141715]/55">Family</td>
                  {products.map((p) => (
                    <td key={p.id} className="py-3 px-3 text-[#141715]">
                      {p.fragranceFamily}
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="py-3 pr-4 text-xs font-semibold text-[#141715]/55">Strength</td>
                  {products.map((p) => (
                    <td key={p.id} className="py-3 px-3 text-[#141715]">
                      {p.intensity}
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="py-3 pr-4 text-xs font-semibold text-[#141715]/55">Top Notes</td>
                  {products.map((p) => (
                    <td key={p.id} className="py-3 px-3 text-xs text-[#141715]/80">
                      {p.topNotes || '—'}
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="py-3 pr-4 text-xs font-semibold text-[#141715]/55">Heart Notes</td>
                  {products.map((p) => (
                    <td key={p.id} className="py-3 px-3 text-xs text-[#141715]/80">
                      {p.middleNotes || '—'}
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="py-3 pr-4 text-xs font-semibold text-[#141715]/55">Base Notes</td>
                  {products.map((p) => (
                    <td key={p.id} className="py-3 px-3 text-xs text-[#141715]/80">
                      {p.baseNotes || '—'}
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="py-3 pr-4 text-xs font-semibold text-[#141715]/55">Sizes & Pricing</td>
                  {products.map((p) => (
                    <td key={p.id} className="py-3 px-3 tabular-nums">
                      <div className="space-y-1 text-xs">
                        {p.variants.map((v) => (
                          <div key={v.id} className="flex items-center justify-between gap-2">
                            <span className="text-[#141715]/70">{v.sizeLabel}</span>
                            <span className="font-semibold text-[#141715]">{formatINR(v.price)}</span>
                          </div>
                        ))}
                      </div>
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="py-4 pr-4" />
                  {products.map((p) => {
                    const v = p.variants[0];
                    return (
                      <td key={p.id} className="py-4 px-3">
                        {v && (
                          <button
                            type="button"
                            onClick={(e) => onAddToCart(p, v, 1, e.currentTarget)}
                            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-[#0B3B2B] text-[#F9F6F0] rounded-lg hover:bg-[#092A20] transition-transform active:scale-95 cursor-pointer tabular-nums"
                          >
                            <ShoppingBag className="w-3.5 h-3.5" />
                            <span>Add {v.sizeLabel} · {formatINR(v.price)}</span>
                          </button>
                        )}
                      </td>
                    );
                  })}
                </tr>
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  );
}
