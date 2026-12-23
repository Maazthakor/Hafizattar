import { useEffect, useRef, useState } from 'react';
import { Menu, ShoppingBag, Volume2, VolumeX, X } from 'lucide-react';
import { AnimatePresence, motion, useAnimation, useReducedMotion } from 'motion/react';
import {
  isSensoryFeedbackEnabled,
  playFlaconAddFeedback,
  setSensoryFeedbackEnabled,
} from '../lib/sensoryFeedback';
import type { NavLinkKey, SiteLink } from '../lib/siteContent';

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
  logoUrl?: string;
  extraLinks?: SiteLink[];
  hiddenLinks?: NavLinkKey[];
  showSoundToggle?: boolean;
  showAccentToggle?: boolean;
  cartCount: number;
  cartPulseKey?: number;
  activeView: 'store' | 'admin';
  onNavigateSection: (sectionId: string) => void;
  onOpenFragranceFinder: () => void;
  onOpenShopkeeper: () => void;
  onOpenBag: () => void;
}

const ACCENT_STORAGE_KEY = 'al_hafiz_accent_theme';

const BAG_BADGE_PARTICLES = [
  { id: 'p1', dx: -16, dy: -22, size: 4, color: '#F5DFAA', delay: 0, duration: 0.72, diamond: true },
  { id: 'p2', dx: -4, dy: -26, size: 5, color: '#D4AF63', delay: 0.03, duration: 0.78, diamond: false },
  { id: 'p3', dx: 12, dy: -23, size: 4, color: '#F2D58F', delay: 0.05, duration: 0.74, diamond: true },
  { id: 'p4', dx: 20, dy: -10, size: 3, color: '#D4AF63', delay: 0.02, duration: 0.68, diamond: false },
  { id: 'p5', dx: -20, dy: -8, size: 3, color: '#E8C97A', delay: 0.04, duration: 0.7, diamond: false },
  { id: 'p6', dx: 6, dy: -16, size: 3, color: '#FFF3CC', delay: 0.07, duration: 0.8, diamond: true },
  { id: 'p7', dx: 16, dy: 10, size: 3, color: '#D4AF63', delay: 0.06, duration: 0.66, diamond: false },
];

export function TopBar({
  shopName,
  navLabels,
  logoUrl = '',
  extraLinks = [],
  hiddenLinks = [],
  showSoundToggle = true,
  showAccentToggle = true,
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
  const [particleBurstId, setParticleBurstId] = useState(0);
  const particleTimerRef = useRef<number | null>(null);
  const prefersReducedMotion = useReducedMotion();
  const badgeControls = useAnimation();
  const prevCountRef = useRef(cartCount);
  const prevPulseRef = useRef(cartPulseKey);

  useEffect(() => {
    const addedItem = cartCount > prevCountRef.current;
    const pulseChanged = prevPulseRef.current !== cartPulseKey;
    const changed = prevCountRef.current !== cartCount || pulseChanged;
    prevCountRef.current = cartCount;
    prevPulseRef.current = cartPulseKey;
    if (!changed || prefersReducedMotion) return;

    badgeControls.stop();
    badgeControls.set({ scale: 0.6, y: -7, rotate: -6 });
    void badgeControls.start({
      scale: 1,
      y: 0,
      rotate: 0,
      transition: {
        type: 'spring',
        stiffness: 460,
        damping: 13,
        mass: 0.72,
      },
    });

    if (addedItem || (pulseChanged && cartPulseKey > 0)) {
      setParticleBurstId((id) => id + 1);
      if (particleTimerRef.current) window.clearTimeout(particleTimerRef.current);
      particleTimerRef.current = window.setTimeout(() => {
        setParticleBurstId(0);
      }, 900);
    }
  }, [cartCount, cartPulseKey, prefersReducedMotion, badgeControls]);

  useEffect(() => {
    return () => {
      if (particleTimerRef.current) window.clearTimeout(particleTimerRef.current);
    };
  }, []);
  const [accentTheme, setAccentTheme] = useState<'emerald' | 'burnish'>(() => {
    if (typeof window === 'undefined') return 'emerald';
    try {
      return window.localStorage.getItem(ACCENT_STORAGE_KEY) === 'burnish' ? 'burnish' : 'emerald';
    } catch {
      return 'emerald';
    }
  });

  useEffect(() => {
    const root = document.documentElement;
    // With the switch hidden, everyone sees the standard colours.
    if (accentTheme === 'burnish' && showAccentToggle) {
      root.setAttribute('data-accent', 'burnish');
    } else {
      root.removeAttribute('data-accent');
    }
    try {
      window.localStorage.setItem(ACCENT_STORAGE_KEY, accentTheme);
    } catch {
      // ignore storage errors in private browsing
    }
  }, [accentTheme, showAccentToggle]);

  const isBurnishGold = accentTheme === 'burnish';
  const toggleAccentTheme = () => {
    setAccentTheme((prev) => (prev === 'burnish' ? 'emerald' : 'burnish'));
  };

  const [sensoryEnabled, setSensoryEnabled] = useState<boolean>(isSensoryFeedbackEnabled);
  useEffect(() => {
    // Hiding the switch also silences the chime for anyone who had turned it on.
    if (!showSoundToggle && sensoryEnabled) {
      setSensoryFeedbackEnabled(false);
      setSensoryEnabled(false);
    }
  }, [showSoundToggle, sensoryEnabled]);
  const toggleSensoryFeedback = () => {
    setSensoryEnabled((prev) => {
      const next = !prev;
      setSensoryFeedbackEnabled(next);
      if (next) {
        playFlaconAddFeedback(true);
      }
      return next;
    });
  };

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

  const navEntries = (
    [
      { key: 'collection', label: labelCollection, run: () => onNavigateSection('collection') },
      { key: 'finder', label: labelFinder, run: onOpenFragranceFinder },
      { key: 'gifts', label: labelGifts, run: () => onNavigateSection('gift-sets') },
      { key: 'community', label: labelCommunity, run: () => onNavigateSection('community') },
      { key: 'admin', label: labelAdmin, run: onOpenShopkeeper },
    ] satisfies Array<{ key: NavLinkKey; label: string; run: () => void }>
  ).filter((entry) => !hiddenLinks.includes(entry.key));

  // The full menu needs a wider screen once the shopkeeper adds links of their own.
  const wide =
    extraLinks.length > 0
      ? { show: 'hidden xl:flex', hide: 'xl:hidden' }
      : { show: 'hidden lg:flex', hide: 'lg:hidden' };

  const linkProps = (url: string) =>
    /^https?:/i.test(url) ? { target: '_blank', rel: 'noopener noreferrer' } : {};

  return (
    <header className="sticky top-0 z-40 bg-[#F9F6F0]/95 backdrop-blur-md border-b border-[#141715]/10 no-print">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-8">
        {/* Zone 1: Single text element wordmark */}
        <button
          type="button"
          onClick={() => handleNav(() => onNavigateSection('top'))}
          className="font-display text-2xl font-semibold tracking-tight text-[#141715] whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0B3B2B] rounded"
        >
          {logoUrl ? (
            <img src={logoUrl} alt={shopName} className="h-10 w-auto max-w-[180px] object-contain" />
          ) : (
            shopName
          )}
        </button>

        {/* Zone 2: single-line nav links */}
        <nav
          className={`${wide.show} items-center gap-5 xl:gap-7 min-w-0 overflow-x-auto no-scrollbar text-sm font-medium text-[#141715]/75`}
        >
          {navEntries.map((entry) => (
            <button
              key={entry.key}
              type="button"
              onClick={entry.run}
              className={`hover:text-[#0B3B2B] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                entry.key === 'admin' && activeView === 'admin' ? 'text-[#0B3B2B] font-semibold underline' : ''
              }`}
            >
              {entry.label}
            </button>
          ))}
          {extraLinks.map((link) => (
            <a
              key={`${link.label}|${link.url}`}
              href={link.url}
              {...linkProps(link.url)}
              className="hover:text-[#0B3B2B] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              {link.label}
            </a>
          ))}
        </nav>

        {/* Zone 3: Sound/Haptic toggle + Accent swatch toggle + 1 primary action */}
        <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
          {showSoundToggle && (
          <button
            type="button"
            onClick={toggleSensoryFeedback}
            aria-pressed={sensoryEnabled}
            aria-label={
              sensoryEnabled
                ? 'Mute add-to-bag chime and haptic feedback'
                : 'Enable gentle oud flacon chime and haptic feedback'
            }
            title={
              sensoryEnabled
                ? 'Flacon chime & haptic ON — click to mute'
                : 'Enable gentle oud flacon chime & haptic feedback'
            }
            className={`hidden sm:inline-flex items-center justify-center min-w-[44px] min-h-[44px] rounded-lg border transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0B3B2B] ${
              sensoryEnabled
                ? 'bg-[#FFFDF7] border-[#D4AF63]/80 text-[#7A5A1A] shadow-xs'
                : 'bg-[#FFFFFF]/70 border-[#141715]/12 text-[#141715]/60 hover:border-[#D4AF63] hover:text-[#141715]'
            }`}
          >
            {sensoryEnabled ? (
              <Volume2 className="w-4 h-4" />
            ) : (
              <VolumeX className="w-4 h-4" />
            )}
          </button>
          )}

          {showAccentToggle && (
          <button
            type="button"
            onClick={toggleAccentTheme}
            aria-pressed={isBurnishGold}
            aria-label={
              isBurnishGold
                ? 'Switch to classic emerald accent'
                : 'Switch to royal burnish gold accent'
            }
            title={isBurnishGold ? 'Royal Burnish Gold (active) — click for Emerald' : 'Switch to Royal Burnish Gold accent'}
            className={`hidden sm:inline-flex items-center gap-1.5 min-h-[44px] px-2.5 rounded-lg border text-[11px] font-semibold transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0B3B2B] ${
              isBurnishGold
                ? 'bg-[#FFFDF9] border-[#C99838]/70 text-[#6B4710] shadow-xs'
                : 'bg-[#FFFFFF]/70 border-[#141715]/12 text-[#141715]/75 hover:border-[#D4AF63]'
            }`}
          >
            <span
              aria-hidden="true"
              className={`w-4 h-4 rounded-full border transition-transform ${
                isBurnishGold
                  ? 'bg-gradient-to-br from-[#F3CF7A] via-[#C99838] to-[#7A5416] border-[#7A5416]/40 scale-105'
                  : 'bg-gradient-to-br from-[#0B3B2B] to-[#D4AF63] border-[#0B3B2B]/30'
              }`}
            />
            <span className="hidden lg:inline whitespace-nowrap">
              {isBurnishGold ? 'Burnish Gold' : 'Emerald'}
            </span>
          </button>
          )}

          <button
            type="button"
            data-bag-target="true"
            onClick={onOpenBag}
            aria-label={`Open shopping bag, ${cartCount} items`}
            className={`inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold tracking-wide bg-[#0B3B2B] text-[#F9F6F0] rounded-lg hover:bg-[#092A20] transition-colors whitespace-nowrap shrink-0 cursor-pointer tabular-nums min-h-[44px] ${
              isPulsing ? 'bag-button-pop' : ''
            }`}
          >
            <ShoppingBag
              className={`w-4 h-4 transition-transform duration-200 motion-reduce:transition-none ${
                isPulsing ? 'scale-110 text-[#D4AF63]' : ''
              }`}
            />
            <span>{labelBag}</span>
            <span className="relative inline-flex items-center justify-center">
              <AnimatePresence>
                {particleBurstId > 0 && !prefersReducedMotion && (
                  <span
                    key={particleBurstId}
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 flex items-center justify-center overflow-visible"
                  >
                    {BAG_BADGE_PARTICLES.map((p) => (
                      <motion.span
                        key={p.id}
                        initial={{ x: 0, y: 0, scale: 0.3, opacity: 0, rotate: p.diamond ? 45 : 0 }}
                        animate={{
                          x: p.dx,
                          y: p.dy,
                          scale: [0.3, 1.15, 0.15],
                          opacity: [0, 0.95, 0],
                          rotate: p.diamond ? 135 : 0,
                        }}
                        transition={{
                          duration: p.duration,
                          delay: p.delay,
                          ease: [0.16, 1, 0.3, 1],
                        }}
                        style={{
                          width: p.size,
                          height: p.size,
                          backgroundColor: p.color,
                          boxShadow: `0 0 ${p.size * 2.5}px ${p.color}`,
                          borderRadius: p.diamond ? '1px' : '9999px',
                        }}
                        className="absolute will-change-transform"
                      />
                    ))}
                  </span>
                )}
              </AnimatePresence>
              <motion.span
                animate={badgeControls}
                className={`relative z-10 inline-flex items-center justify-center min-w-[20px] h-5 px-1.5 rounded-md text-[11px] font-bold tabular-nums will-change-transform transition-colors ${
                  cartCount > 0
                    ? 'bg-[#D4AF63] text-[#0B0E0D]'
                    : 'bg-white/15 text-[#F9F6F0]'
                } ${isPulsing ? 'shadow-[0_0_0_3px_rgba(212,175,99,0.32)]' : ''}`}
              >
                {cartCount}
              </motion.span>
            </span>
          </button>

          <button
            type="button"
            aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
            onClick={() => setMobileMenuOpen((v) => !v)}
            className={`${wide.hide} p-2 rounded-lg text-[#141715] hover:bg-[#141715]/5 min-w-[44px] min-h-[44px] flex items-center justify-center cursor-pointer`}
          >
            {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {mobileMenuOpen && (
        <div className={`${wide.hide} border-t border-[#141715]/10 bg-[#F9F6F0] px-4 py-3 flex flex-col gap-1`}>
          {navEntries.map((entry) => (
            <button
              key={entry.key}
              type="button"
              onClick={() => handleNav(entry.run)}
              className={
                entry.key === 'admin'
                  ? 'text-left py-2.5 px-2 text-sm font-semibold text-[#0B3B2B] hover:bg-[#0B3B2B]/5 rounded-md'
                  : 'text-left py-2.5 px-2 text-sm font-medium text-[#141715] hover:bg-[#141715]/5 rounded-md'
              }
            >
              {entry.label}
            </button>
          ))}
          {extraLinks.map((link) => (
            <a
              key={`${link.label}|${link.url}`}
              href={link.url}
              {...linkProps(link.url)}
              onClick={() => setMobileMenuOpen(false)}
              className="text-left py-2.5 px-2 text-sm font-medium text-[#141715] hover:bg-[#141715]/5 rounded-md"
            >
              {link.label}
            </a>
          ))}
          {showAccentToggle && (
          <button
            type="button"
            onClick={toggleAccentTheme}
            aria-pressed={isBurnishGold}
            className="mt-1 pt-2.5 border-t border-[#141715]/10 text-left py-2.5 px-2 text-sm font-medium text-[#141715] hover:bg-[#141715]/5 rounded-md flex items-center justify-between gap-2"
          >
            <span>Accent Theme</span>
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#6B4710]">
              <span
                aria-hidden="true"
                className={`w-3.5 h-3.5 rounded-full border ${
                  isBurnishGold
                    ? 'bg-gradient-to-br from-[#F3CF7A] via-[#C99838] to-[#7A5416] border-[#7A5416]/40'
                    : 'bg-gradient-to-br from-[#0B3B2B] to-[#D4AF63] border-[#0B3B2B]/30'
                }`}
              />
              {isBurnishGold ? 'Burnish Gold' : 'Emerald'}
            </span>
          </button>
          )}
          {showSoundToggle && (
          <button
            type="button"
            onClick={toggleSensoryFeedback}
            aria-pressed={sensoryEnabled}
            className="text-left py-2.5 px-2 text-sm font-medium text-[#141715] hover:bg-[#141715]/5 rounded-md flex items-center justify-between gap-2"
          >
            <span>Flacon Chime &amp; Haptic</span>
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#6B4710]">
              {sensoryEnabled ? (
                <>
                  <Volume2 className="w-3.5 h-3.5" />
                  <span>On</span>
                </>
              ) : (
                <>
                  <VolumeX className="w-3.5 h-3.5" />
                  <span>Off</span>
                </>
              )}
            </span>
          </button>
          )}
        </div>
      )}
    </header>
  );
}
