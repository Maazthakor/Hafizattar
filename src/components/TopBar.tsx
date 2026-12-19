import { useEffect, useState } from 'react';
import { Menu, ShoppingBag, X } from 'lucide-react';

export interface TopBarLabels {
  collection?: string;
  finder?: string;
  gifts?: string;
  community?: string;
  admin?: string;
  bag?: string;
}

interface TopBarProps {
  shopName: string;
  navLabels?: TopBarLabels;
  cartCount: number;
  cartPulseKey?: number;
  activeView: 'store' | 'admin';
  onNavigateSection: (sectionId: string) => void;
  onOpenFragranceFinder: () => void;
  onOpenShopkeeper: () => void;
  onOpenBag: () => void;
}

export function TopBar({
  shopName,
  navLabels,
  cartCount,
  cartPulseKey = 0,
  activeView,
  onNavigateSection,
  onOpenFragranceFinder,
  onOpenShopkeeper,
  onOpenBag,
}: TopBarProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [isPulsing, setIsPulsing] = useState(false);

  const labelCollection = navLabels?.collection?.trim() || 'Collection';
  const labelFinder = navLabels?.finder?.trim() || 'Fragrance Finder';
  const labelGifts = navLabels?.gifts?.trim() || 'Gift Sets';
  const labelCommunity = navLabels?.community?.trim() || 'Community';
  const labelAdmin = navLabels?.admin?.trim() || 'Shopkeeper';
  const labelBag = navLabels?.bag?.trim() || 'Bag';

  useEffect(() => {
    if (cartPulseKey <= 0) return;
    setIsPulsing(true);
    const timer = window.setTimeout(() => setIsPulsing(false), 600);
    return () => window.clearTimeout(timer);
  }, [cartPulseKey]);

  const handleNav = (fn: () => void) => {
    setMobileMenuOpen(false);
    fn();
  };

  return (
    <header className="sticky top-0 z-40 bg-[#F9F6F0]/95 backdrop-blur-md border-b border-[#141715]/10 no-print">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-8">
        {/* Zone 1: Single text element wordmark */}
        <button
          type="button"
          onClick={() => handleNav(() => onNavigateSection('top'))}
          className="font-display text-2xl font-semibold tracking-tight text-[#141715] whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0B3B2B] rounded"
        >
          {shopName}
        </button>

        {/* Zone 2: 5 concise single-line nav links */}
        <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-[#141715]/75">
          <button
            type="button"
            onClick={() => onNavigateSection('collection')}
            className="hover:text-[#0B3B2B] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {labelCollection}
          </button>
          <button
            type="button"
            onClick={onOpenFragranceFinder}
            className="hover:text-[#0B3B2B] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {labelFinder}
          </button>
          <button
            type="button"
            onClick={() => onNavigateSection('gift-sets')}
            className="hover:text-[#0B3B2B] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {labelGifts}
          </button>
          <button
            type="button"
            onClick={() => onNavigateSection('community')}
            className="hover:text-[#0B3B2B] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {labelCommunity}
          </button>
          <button
            type="button"
            onClick={onOpenShopkeeper}
            className={`hover:text-[#0B3B2B] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              activeView === 'admin' ? 'text-[#0B3B2B] font-semibold underline' : ''
            }`}
          >
            {labelAdmin}
          </button>
        </nav>

        {/* Zone 3: 1 primary action */}
        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={onOpenBag}
            aria-label={`Open shopping bag, ${cartCount} items`}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold tracking-wide bg-[#0B3B2B] text-[#F9F6F0] rounded-lg hover:bg-[#092A20] transition-colors whitespace-nowrap shrink-0 cursor-pointer tabular-nums min-h-[40px]"
          >
            <ShoppingBag
              className={`w-4 h-4 transition-transform duration-200 motion-reduce:transition-none ${
                isPulsing ? 'scale-110 text-[#D4AF63]' : ''
              }`}
            />
            <span>{labelBag}</span>
            <span
              key={cartPulseKey}
              className={`inline-flex items-center justify-center min-w-[20px] h-5 px-1.5 rounded-md text-[11px] font-bold tabular-nums transition-colors ${
                cartCount > 0
                  ? 'bg-[#D4AF63] text-[#0B0E0D]'
                  : 'bg-white/15 text-[#F9F6F0]'
              } ${cartPulseKey > 0 ? 'bag-badge-pulse' : ''}`}
            >
              {cartCount}
            </span>
          </button>

          <button
            type="button"
            aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
            onClick={() => setMobileMenuOpen((v) => !v)}
            className="md:hidden p-2 rounded-lg text-[#141715] hover:bg-[#141715]/5 min-w-[44px] min-h-[44px] flex items-center justify-center cursor-pointer"
          >
            {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {mobileMenuOpen && (
        <div className="md:hidden border-t border-[#141715]/10 bg-[#F9F6F0] px-4 py-3 flex flex-col gap-1">
          <button
            type="button"
            onClick={() => handleNav(() => onNavigateSection('collection'))}
            className="text-left py-2.5 px-2 text-sm font-medium text-[#141715] hover:bg-[#141715]/5 rounded-md"
          >
            {labelCollection}
          </button>
          <button
            type="button"
            onClick={() => handleNav(onOpenFragranceFinder)}
            className="text-left py-2.5 px-2 text-sm font-medium text-[#141715] hover:bg-[#141715]/5 rounded-md"
          >
            {labelFinder}
          </button>
          <button
            type="button"
            onClick={() => handleNav(() => onNavigateSection('gift-sets'))}
            className="text-left py-2.5 px-2 text-sm font-medium text-[#141715] hover:bg-[#141715]/5 rounded-md"
          >
            {labelGifts}
          </button>
          <button
            type="button"
            onClick={() => handleNav(() => onNavigateSection('community'))}
            className="text-left py-2.5 px-2 text-sm font-medium text-[#141715] hover:bg-[#141715]/5 rounded-md"
          >
            {labelCommunity}
          </button>
          <button
            type="button"
            onClick={() => handleNav(onOpenShopkeeper)}
            className="text-left py-2.5 px-2 text-sm font-semibold text-[#0B3B2B] hover:bg-[#0B3B2B]/5 rounded-md"
          >
            {labelAdmin}
          </button>
        </div>
      )}
    </header>
  );
}
