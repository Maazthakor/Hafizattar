import { useEffect, useMemo, useState } from 'react';
import {
  Bookmark,
  BookmarkCheck,
  Check,
  Copy,
  Droplets,
  Layers,
  MessageCircle,
  Share2,
  ShoppingBag,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { formatINR, getResponsiveSrcSet } from '../lib/imageUtils';
import type { ProductDTO, ProductVariantDTO } from '../types/store';

const SAVED_BLENDS_STORAGE_KEY = 'al_hafiz_saved_blends_v1';

interface SavedBlend {
  id: string;
  name: string;
  baseId: number;
  topId: number;
  baseSizeId?: number;
  topSizeId?: number;
  baseName: string;
  topName: string;
  ratioLabel: string;
  createdAt: string;
}

function loadSavedBlends(): SavedBlend[] {
  try {
    const raw = localStorage.getItem(SAVED_BLENDS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function buildBlendShareUrl(
  baseId: number,
  topId: number,
  baseSizeId?: number,
  topSizeId?: number,
  name?: string,
): string {
  const url = new URL(window.location.href);
  url.searchParams.set(
    'blend',
    [baseId, topId, baseSizeId ?? '', topSizeId ?? ''].join('-'),
  );
  if (name?.trim()) {
    url.searchParams.set('blendName', name.trim().slice(0, 60));
  } else {
    url.searchParams.delete('blendName');
  }
  url.hash = 'layering-guide';
  return url.toString();
}

interface LayeringGuideSectionProps {
  products: ProductDTO[];
  onOpenDetail: (product: ProductDTO) => void;
  onAddToCart: (
    product: ProductDTO,
    variant: ProductVariantDTO,
    qty: number,
    sourceEl?: HTMLElement | null,
  ) => void;
}

type OccasionId = 'evening' | 'daily' | 'jummah' | 'dusk';

interface OccasionPreset {
  id: OccasionId;
  label: string;
  subtitle: string;
  preferredBase: string[];
  preferredTop: string[];
  mood: string;
  pulsePoints: string;
}

const OCCASION_PRESETS: OccasionPreset[] = [
  {
    id: 'evening',
    label: 'Evening & Majlis',
    subtitle: 'Deep Oud + Velvety Musk',
    preferredBase: ['oud', 'black musk', 'amber'],
    preferredTop: ['white musk', 'rose', 'amber'],
    mood: 'Smoky resinous depth softened by a clean, luminous skin halo.',
    pulsePoints: 'Warm wrists, behind the ears, and collar edge',
  },
  {
    id: 'daily',
    label: 'Daily Elegance',
    subtitle: 'Sandalwood + Clean Musk',
    preferredBase: ['woody', 'white musk', 'fresh'],
    preferredTop: ['white musk', 'fresh', 'floral'],
    mood: 'Calm, crisp refinement suited for the office and warm afternoons.',
    pulsePoints: 'Inner wrists and base of the throat',
  },
  {
    id: 'jummah',
    label: 'Jummah & Nikah',
    subtitle: 'Aged Oud + Taif Rose',
    preferredBase: ['oud', 'amber', 'woody'],
    preferredTop: ['rose', 'white musk', 'floral'],
    mood: 'Classic ceremonial radiance balancing rich agarwood with dewy petals.',
    pulsePoints: 'Wrists, nape of the neck, and a light touch on cotton or silk cuffs',
  },
  {
    id: 'dusk',
    label: 'Saffron & Dusk',
    subtitle: 'Golden Amber + Black Musk',
    preferredBase: ['amber', 'black musk', 'oud'],
    preferredTop: ['black musk', 'rose', 'fresh'],
    mood: 'Warm spice and dark musk engineered for cool nights and festive gatherings.',
    pulsePoints: 'Inner elbows, chest, and behind both ears',
  },
];

function getFirstInStockVariant(product: ProductDTO): ProductVariantDTO | undefined {
  return product.variants.find((v) => v.stockQuantity > 0) ?? product.variants[0];
}

function hasInStockVariant(product: ProductDTO): boolean {
  return product.variants.some((v) => v.stockQuantity > 0);
}

function matchesKeyword(product: ProductDTO, keyword: string): boolean {
  const haystack = `${product.categoryName} ${product.fragranceFamily} ${product.name}`.toLowerCase();
  return haystack.includes(keyword);
}

function intensityScore(intensity: string): number {
  const norm = intensity.toLowerCase();
  if (norm.includes('intense') || norm.includes('strong')) return 3;
  if (norm.includes('mild') || norm.includes('soft') || norm.includes('light')) return 1;
  return 2;
}

function buildPairInsights(base: ProductDTO, top: ProductDTO) {
  const baseScore = intensityScore(base.intensity);
  const topScore = intensityScore(top.intensity);

  const longevity = Math.min(98, 66 + baseScore * 8 + topScore * 2);
  const projection = Math.min(95, 42 + baseScore * 11 + topScore * 5);
  const warmth = Math.min(
    96,
    46 +
      (matchesKeyword(base, 'oud') || matchesKeyword(base, 'amber') || matchesKeyword(base, 'black musk')
        ? 28
        : 12) +
      (matchesKeyword(top, 'rose') || matchesKeyword(top, 'amber') || matchesKeyword(top, 'black musk')
        ? 16
        : 6),
  );

  const ratioLabel =
    baseScore > topScore
      ? '1 : 2'
      : baseScore < topScore
      ? '2 : 1'
      : '1 : 1';
  const ratioHint =
    baseScore > topScore
      ? `One light swipe of ${base.name} beneath two dabs of ${top.name} keeps the trail balanced and airy.`
      : baseScore < topScore
      ? `Two measured swipes of ${base.name} anchor a single luminous dab of ${top.name}.`
      : `Equal single swipes create a seamless harmony between both oils.`;

  const baseFamily = base.fragranceFamily || base.categoryName || 'Oud';
  const topFamily = top.fragranceFamily || top.categoryName || 'Musk';

  const accordName =
    baseFamily.toLowerCase().includes('oud') && topFamily.toLowerCase().includes('white musk')
      ? 'Velvet Oud Halo'
      : baseFamily.toLowerCase().includes('oud') && topFamily.toLowerCase().includes('rose')
      ? 'Royal Oud & Rose'
      : baseFamily.toLowerCase().includes('amber') && topFamily.toLowerCase().includes('black musk')
      ? 'Nocturnal Saffron Noir'
      : baseFamily.toLowerCase().includes('woody') && topFamily.toLowerCase().includes('fresh')
      ? 'Monsoon Sandalwood Mist'
      : baseFamily.toLowerCase().includes('black musk')
      ? `Smoked ${topFamily} Reserve`
      : `${baseFamily} & ${topFamily} Signature`;

  const combinedNotes = Array.from(
    new Set(
      [base.baseNotes, top.topNotes, base.topNotes, top.baseNotes]
        .flatMap((n) => (n ? n.split(/[,/·]+/) : []))
        .map((s) => s.trim())
        .filter(Boolean),
    ),
  ).slice(0, 6);

  return { longevity, projection, warmth, ratioLabel, ratioHint, accordName, combinedNotes };
}

function MeterBar({ label, value }: { label: string; value: number }) {
  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between text-xs">
        <span className="font-medium text-[#141715]/75">{label}</span>
        <span className="font-semibold text-[#0B3B2B] tabular-nums">{value}%</span>
      </div>
      <div className="h-1.5 w-full rounded-full bg-[#F1ECE1] overflow-hidden">
        <div
          className="h-full rounded-full bg-gradient-to-r from-[#0B3B2B] to-[#B68D40] transition-all duration-300 ease-out"
          style={{ width: `${value}%` }}
        />
      </div>
    </div>
  );
}

export function LayeringGuideSection({
  products,
  onOpenDetail,
  onAddToCart,
}: LayeringGuideSectionProps) {
  const layerableProducts = useMemo(() => {
    const singles = products.filter(
      (p) =>
        hasInStockVariant(p) &&
        !p.categoryName.toLowerCase().includes('gift'),
    );
    return singles.length >= 2 ? singles : products.filter(hasInStockVariant);
  }, [products]);

  const baseCandidates = useMemo(() => {
    const preferred = layerableProducts.filter((p) =>
      ['oud', 'black musk', 'amber', 'woody'].some((k) => matchesKeyword(p, k)),
    );
    return preferred.length >= 2 ? preferred : layerableProducts;
  }, [layerableProducts]);

  const topCandidates = useMemo(() => {
    const preferred = layerableProducts.filter((p) =>
      ['white musk', 'rose', 'fresh', 'floral', 'amber'].some((k) => matchesKeyword(p, k)),
    );
    return preferred.length >= 2 ? preferred : layerableProducts;
  }, [layerableProducts]);

  const pickPresetPair = (preset: OccasionPreset): [number, number] => {
    let base: ProductDTO | undefined;
    for (const kw of preset.preferredBase) {
      base = baseCandidates.find((p) => matchesKeyword(p, kw));
      if (base) break;
    }
    if (!base) base = baseCandidates[0] ?? layerableProducts[0];

    let top: ProductDTO | undefined;
    for (const kw of preset.preferredTop) {
      top = topCandidates.find((p) => p.id !== base?.id && matchesKeyword(p, kw));
      if (top) break;
    }
    if (!top) {
      top =
        topCandidates.find((p) => p.id !== base?.id) ??
        layerableProducts.find((p) => p.id !== base?.id) ??
        base;
    }
    return [base?.id ?? 0, top?.id ?? 0];
  };

  const [activeOccasion, setActiveOccasion] = useState<OccasionId>('evening');
  const [customBaseId, setCustomBaseId] = useState<number | null>(null);
  const [customTopId, setCustomTopId] = useState<number | null>(null);
  const [baseSizeId, setBaseSizeId] = useState<number | null>(null);
  const [topSizeId, setTopSizeId] = useState<number | null>(null);
  const [duoAdded, setDuoAdded] = useState(false);

  const [savedBlends, setSavedBlends] = useState<SavedBlend[]>(loadSavedBlends);
  const [showSaveInput, setShowSaveInput] = useState(false);
  const [blendNameInput, setBlendNameInput] = useState('');
  const [saveFeedback, setSaveFeedback] = useState('');
  const [showSharePanel, setShowSharePanel] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [loadedBlendName, setLoadedBlendName] = useState<string | null>(null);
  const [appliedUrlBlend, setAppliedUrlBlend] = useState(false);

  useEffect(() => {
    try {
      localStorage.setItem(SAVED_BLENDS_STORAGE_KEY, JSON.stringify(savedBlends));
    } catch {
      // ignore storage quota
    }
  }, [savedBlends]);

  useEffect(() => {
    if (appliedUrlBlend || layerableProducts.length < 2) return;
    const params = new URLSearchParams(window.location.search);
    const blendParam = params.get('blend');
    if (!blendParam) return;
    const [bId, tId, bSize, tSize] = blendParam.split('-').map((s) => Number(s) || 0);
    const foundBase = layerableProducts.find((p) => p.id === bId);
    const foundTop = layerableProducts.find((p) => p.id === tId && p.id !== bId);
    if (foundBase && foundTop) {
      setCustomBaseId(foundBase.id);
      setCustomTopId(foundTop.id);
      setBaseSizeId(bSize > 0 ? bSize : null);
      setTopSizeId(tSize > 0 ? tSize : null);
      const sharedName = params.get('blendName')?.trim();
      if (sharedName) setLoadedBlendName(sharedName);
      setAppliedUrlBlend(true);
      window.setTimeout(() => {
        document.getElementById('layering-guide')?.scrollIntoView({ behavior: 'smooth' });
      }, 250);
    }
  }, [appliedUrlBlend, layerableProducts]);

  if (layerableProducts.length < 2) {
    return null;
  }

  const preset =
    OCCASION_PRESETS.find((o) => o.id === activeOccasion) ?? OCCASION_PRESETS[0];
  const [defaultBaseId, defaultTopId] = pickPresetPair(preset);

  const selectedBase =
    layerableProducts.find((p) => p.id === (customBaseId ?? defaultBaseId)) ??
    layerableProducts[0];
  const selectedTop =
    layerableProducts.find(
      (p) => p.id === (customTopId ?? defaultTopId) && p.id !== selectedBase.id,
    ) ??
    layerableProducts.find((p) => p.id !== selectedBase.id) ??
    layerableProducts[1];

  const baseVariant =
    selectedBase.variants.find((v) => v.id === baseSizeId && v.stockQuantity > 0) ??
    getFirstInStockVariant(selectedBase);
  const topVariant =
    selectedTop.variants.find((v) => v.id === topSizeId && v.stockQuantity > 0) ??
    getFirstInStockVariant(selectedTop);

  const insights = buildPairInsights(selectedBase, selectedTop);
  const duoTotal = (baseVariant?.price ?? 0) + (topVariant?.price ?? 0);
  const isCustomMode = customBaseId !== null || customTopId !== null;

  const handleSelectOccasion = (id: OccasionId) => {
    setActiveOccasion(id);
    setCustomBaseId(null);
    setCustomTopId(null);
    setBaseSizeId(null);
    setTopSizeId(null);
    setLoadedBlendName(null);
    setShowSaveInput(false);
    setShowSharePanel(false);
  };

  const handlePickBase = (id: number) => {
    setCustomBaseId(id);
    setBaseSizeId(null);
    setLoadedBlendName(null);
    if (selectedTop.id === id) {
      const nextTop = layerableProducts.find((p) => p.id !== id);
      if (nextTop) {
        setCustomTopId(nextTop.id);
        setTopSizeId(null);
      }
    }
  };

  const handlePickTop = (id: number) => {
    setCustomTopId(id);
    setTopSizeId(null);
    setLoadedBlendName(null);
    if (selectedBase.id === id) {
      const nextBase = layerableProducts.find((p) => p.id !== id);
      if (nextBase) {
        setCustomBaseId(nextBase.id);
        setBaseSizeId(null);
      }
    }
  };

  const handleAddDuo = (sourceEl?: HTMLElement | null) => {
    if (!baseVariant || !topVariant) return;
    onAddToCart(selectedBase, baseVariant, 1, sourceEl);
    window.setTimeout(() => {
      onAddToCart(selectedTop, topVariant, 1, sourceEl);
    }, 110);
    setDuoAdded(true);
    window.setTimeout(() => setDuoAdded(false), 1400);
  };

  const activeBlendTitle = loadedBlendName || insights.accordName;
  const activeShareUrl =
    typeof window !== 'undefined'
      ? buildBlendShareUrl(
          selectedBase.id,
          selectedTop.id,
          baseVariant?.id,
          topVariant?.id,
          activeBlendTitle,
        )
      : '';
  const activeShareMessage = `My custom Al-Hafiz Perfume blend — *${activeBlendTitle}*\n• Base: ${selectedBase.name}${baseVariant ? ` (${baseVariant.sizeLabel})` : ''}\n• Layer: ${selectedTop.name}${topVariant ? ` (${topVariant.sizeLabel})` : ''}\n• Ratio: ${insights.ratioLabel}\nTry this pairing: ${activeShareUrl}`;
  const whatsappShareHref = `https://wa.me/?text=${encodeURIComponent(activeShareMessage)}`;

  const handleSaveCurrentBlend = (e?: React.FormEvent) => {
    e?.preventDefault();
    const name = blendNameInput.trim() || insights.accordName;
    const blendKey = `${selectedBase.id}-${selectedTop.id}-${baseVariant?.id ?? 0}-${topVariant?.id ?? 0}`;
    const entry: SavedBlend = {
      id: blendKey,
      name,
      baseId: selectedBase.id,
      topId: selectedTop.id,
      baseSizeId: baseVariant?.id,
      topSizeId: topVariant?.id,
      baseName: selectedBase.name,
      topName: selectedTop.name,
      ratioLabel: insights.ratioLabel,
      createdAt: new Date().toISOString(),
    };
    setSavedBlends((prev) => [entry, ...prev.filter((b) => b.id !== blendKey)].slice(0, 12));
    setLoadedBlendName(name);
    setShowSaveInput(false);
    setSaveFeedback('Saved!');
    window.setTimeout(() => setSaveFeedback(''), 2000);
  };

  const handleLoadBlend = (blend: SavedBlend) => {
    const foundBase = layerableProducts.find((p) => p.id === blend.baseId);
    const foundTop = layerableProducts.find((p) => p.id === blend.topId);
    if (!foundBase || !foundTop) return;
    setCustomBaseId(foundBase.id);
    setCustomTopId(foundTop.id);
    setBaseSizeId(blend.baseSizeId ?? null);
    setTopSizeId(blend.topSizeId ?? null);
    setLoadedBlendName(blend.name);
    setShowSaveInput(false);
    setShowSharePanel(false);
  };

  const handleCopyShareLink = async (url: string, key: string) => {
    try {
      await navigator.clipboard.writeText(url);
      setCopiedId(key);
      window.setTimeout(() => setCopiedId((prev) => (prev === key ? null : prev)), 2000);
    } catch {
      // Fallback via temporary textarea for restricted clipboard contexts
      const textarea = document.createElement('textarea');
      textarea.value = url;
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand('copy');
      textarea.remove();
      setCopiedId(key);
      window.setTimeout(() => setCopiedId((prev) => (prev === key ? null : prev)), 2000);
    }
  };

  const handleShareClick = async () => {
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: `${activeBlendTitle} · Custom Attar Blend`,
          text: `${selectedBase.name} + ${selectedTop.name} (${insights.ratioLabel} ratio)`,
          url: activeShareUrl,
        });
        return;
      } catch (err) {
        if ((err as { name?: string })?.name === 'AbortError') return;
      }
    }
    setShowSharePanel((prev) => !prev);
    setShowSaveInput(false);
  };

  const isCurrentBlendSaved = savedBlends.some(
    (b) =>
      b.baseId === selectedBase.id &&
      b.topId === selectedTop.id &&
      (b.baseSizeId ?? 0) === (baseVariant?.id ?? 0) &&
      (b.topSizeId ?? 0) === (topVariant?.id ?? 0),
  );

  return (
    <section
      id="layering-guide"
      className="bg-[#0B3B2B] bg-arabesque-lattice text-[#F9F6F0] py-14 sm:py-16 border-y border-[#D4AF63]/20"
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
        {/* Section Heading */}
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
          <div className="space-y-2 max-w-2xl">
            <p className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-widest text-[#D4AF63]">
              <Layers className="w-3.5 h-3.5" />
              <span>Perfumer&apos;s Layering Guide</span>
            </p>
            <h2 className="font-display text-3xl sm:text-4xl lg:text-[2.75rem] font-semibold leading-tight text-[#F9F6F0]">
              Compose Your Signature Oud &amp; Musk Ritual
            </h2>
            <p className="text-sm sm:text-base text-[#F9F6F0]/75 leading-relaxed">
              In traditional Arabic perfumery, concentrated alcohol-free oils bloom richest when layered. Pair a grounding base with a luminous finishing oil to craft a lasting personal trail.
            </p>
          </div>

          {/* Occasion Tabs */}
          <div
            role="tablist"
            aria-label="Layering occasions"
            className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1 shrink-0"
          >
            {OCCASION_PRESETS.map((item) => {
              const active = !isCustomMode && activeOccasion === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => handleSelectOccasion(item.id)}
                  className={`min-h-[44px] px-4 py-2 rounded-lg text-xs sm:text-sm font-semibold whitespace-nowrap shrink-0 border transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#D4AF63] text-[#0B0E0D] border-[#D4AF63]'
                      : 'bg-[#07291E]/70 text-[#F9F6F0]/85 border-[#D4AF63]/25 hover:border-[#D4AF63]/70 hover:text-[#FFFFFF]'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Interactive Pairing Studio Card */}
        <div className="bg-[#F9F6F0] text-[#141715] rounded-2xl border border-[#D4AF63]/35 shadow-2xl overflow-hidden grid grid-cols-1 lg:grid-cols-12">
          {/* Left: Interactive Duo Selector (Base + Finishing Layer) */}
          <div className="lg:col-span-7 p-5 sm:p-7 space-y-6">
            {/* Step 1: Base Oil */}
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-[#7A5A1A]">
                    Step 1 · Anchor Oil
                  </span>
                  <h3 className="font-display text-2xl font-semibold text-[#141715]">
                    Choose a Base (Oud, Musk or Amber)
                  </h3>
                </div>
                <span className="hidden sm:inline text-xs text-[#141715]/55">
                  Applied first on warm skin
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {baseCandidates.slice(0, 4).map((prod) => {
                  const active = prod.id === selectedBase.id;
                  const firstVar = getFirstInStockVariant(prod);
                  return (
                    <button
                      key={prod.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() => handlePickBase(prod.id)}
                      className={`text-left p-2.5 rounded-xl border flex items-center gap-3 transition-all cursor-pointer min-h-[72px] ${
                        active
                          ? 'bg-[#FFFFFF] border-[#0B3B2B] ring-1 ring-[#0B3B2B] shadow-sm'
                          : 'bg-[#FFFFFF]/70 border-[#141715]/10 hover:border-[#D4AF63]'
                      }`}
                    >
                      <div className="w-12 h-12 rounded-lg overflow-hidden bg-[#F1ECE1] shrink-0">
                        {prod.images[0]?.url ? (
                          <img
                            src={prod.images[0].url}
                            srcSet={getResponsiveSrcSet(prod.images[0].url)}
                            sizes="48px"
                            alt={prod.name}
                            loading="lazy"
                            decoding="async"
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center bg-[#0B3B2B] text-[#D4AF63]">
                            <Droplets className="w-4 h-4" />
                          </div>
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="text-sm font-semibold text-[#141715] truncate">
                          {prod.name}
                        </div>
                        <div className="text-xs text-[#141715]/60 truncate tabular-nums">
                          {prod.categoryName} · {prod.intensity}
                          {firstVar ? ` · ${formatINR(firstVar.price)}` : ''}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Step 2: Top / Finishing Oil */}
            <div className="space-y-3 pt-4 border-t border-[#141715]/10">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-[#7A5A1A]">
                    Step 2 · Finishing Veil
                  </span>
                  <h3 className="font-display text-2xl font-semibold text-[#141715]">
                    Layer With a Brightener (White Musk, Rose or Fresh)
                  </h3>
                </div>
                <span className="hidden sm:inline text-xs text-[#141715]/55">
                  Dabbed on after 60 seconds
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {topCandidates
                  .filter((p) => p.id !== selectedBase.id)
                  .slice(0, 4)
                  .map((prod) => {
                    const active = prod.id === selectedTop.id;
                    const firstVar = getFirstInStockVariant(prod);
                    return (
                      <button
                        key={prod.id}
                        type="button"
                        aria-pressed={active}
                        onClick={() => handlePickTop(prod.id)}
                        className={`text-left p-2.5 rounded-xl border flex items-center gap-3 transition-all cursor-pointer min-h-[72px] ${
                          active
                            ? 'bg-[#FFFFFF] border-[#0B3B2B] ring-1 ring-[#0B3B2B] shadow-sm'
                            : 'bg-[#FFFFFF]/70 border-[#141715]/10 hover:border-[#D4AF63]'
                        }`}
                      >
                        <div className="w-12 h-12 rounded-lg overflow-hidden bg-[#F1ECE1] shrink-0">
                          {prod.images[0]?.url ? (
                            <img
                              src={prod.images[0].url}
                              srcSet={getResponsiveSrcSet(prod.images[0].url)}
                              sizes="48px"
                              alt={prod.name}
                              loading="lazy"
                              decoding="async"
                              referrerPolicy="no-referrer"
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <div className="w-full h-full flex items-center justify-center bg-[#0B3B2B] text-[#D4AF63]">
                              <Sparkles className="w-4 h-4" />
                            </div>
                          )}
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="text-sm font-semibold text-[#141715] truncate">
                            {prod.name}
                          </div>
                          <div className="text-xs text-[#141715]/60 truncate tabular-nums">
                            {prod.categoryName} · {prod.intensity}
                            {firstVar ? ` · ${formatINR(firstVar.price)}` : ''}
                          </div>
                        </div>
                      </button>
                    );
                  })}
              </div>
            </div>

            {/* Selected Bottle Size Quick Controls */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-4 border-t border-[#141715]/10">
              {[
                {
                  roleLabel: 'Base Oil',
                  product: selectedBase,
                  selectedVar: baseVariant,
                  onSelectVar: setBaseSizeId,
                },
                {
                  roleLabel: 'Finishing Layer',
                  product: selectedTop,
                  selectedVar: topVariant,
                  onSelectVar: setTopSizeId,
                },
              ].map(({ roleLabel, product: prod, selectedVar, onSelectVar }) => (
                <div
                  key={`${roleLabel}-${prod.id}`}
                  className="bg-[#FFFFFF] border border-[#141715]/10 rounded-xl p-3.5 space-y-2"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-[11px] font-semibold text-[#7A5A1A]">{roleLabel}</div>
                      <button
                        type="button"
                        onClick={() => onOpenDetail(prod)}
                        className="text-sm font-semibold text-[#141715] hover:text-[#0B3B2B] hover:underline text-left truncate block max-w-full cursor-pointer"
                      >
                        {prod.name}
                      </button>
                    </div>
                    <span className="text-sm font-bold text-[#141715] tabular-nums shrink-0">
                      {selectedVar ? formatINR(selectedVar.price) : '—'}
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {prod.variants
                      .filter((v) => v.stockQuantity > 0)
                      .slice(0, 4)
                      .map((v) => {
                        const isSelected = selectedVar?.id === v.id;
                        return (
                          <button
                            key={v.id}
                            type="button"
                            onClick={() => onSelectVar(v.id)}
                            className={`min-h-[34px] px-2.5 text-xs font-medium rounded-md border tabular-nums transition-colors cursor-pointer ${
                              isSelected
                                ? 'bg-[#0B3B2B] text-[#F9F6F0] border-[#0B3B2B]'
                                : 'bg-[#F9F6F0] text-[#141715]/80 border-[#141715]/15 hover:border-[#0B3B2B]'
                            }`}
                          >
                            {v.sizeLabel}
                          </button>
                        );
                      })}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Right: Live Pairing Notes, Ratio & Add Duo CTA */}
          <div className="lg:col-span-5 bg-[#FFFFFF] border-t lg:border-t-0 lg:border-l border-[#141715]/10 p-5 sm:p-7 flex flex-col justify-between gap-6">
            <div className="space-y-5">
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-semibold text-[#7A5A1A]">
                    {isCustomMode ? 'Custom Pairing' : preset.label}
                  </span>
                  <span className="font-semibold text-[#0B3B2B] tabular-nums">
                    Ratio {insights.ratioLabel}
                  </span>
                </div>
                <h3 className="font-display text-3xl font-semibold text-[#141715] leading-tight">
                  {activeBlendTitle}
                </h3>
                <p className="text-sm text-[#141715]/75 leading-relaxed">
                  {isCustomMode
                    ? insights.ratioHint
                    : preset.mood}
                </p>
              </div>

              {/* Accord Performance Bars */}
              <div className="space-y-3 pt-4 border-t border-[#141715]/10">
                <MeterBar label="Skin Longevity" value={insights.longevity} />
                <MeterBar label="Sillage & Trail" value={insights.projection} />
                <MeterBar label="Warmth & Depth" value={insights.warmth} />
              </div>

              {/* Harmonized Notes */}
              {insights.combinedNotes.length > 0 && (
                <div className="pt-4 border-t border-[#141715]/10 space-y-1.5">
                  <div className="text-xs font-semibold text-[#141715]/60">
                    Harmonized Scent Notes
                  </div>
                  <p className="text-sm font-medium text-[#141715]/90 leading-relaxed">
                    {insights.combinedNotes.join(' · ')}
                  </p>
                </div>
              )}

              {/* Perfumer Application Ritual */}
              <div className="pt-4 border-t border-[#141715]/10 space-y-2.5">
                <div className="text-xs font-semibold text-[#141715]/60">
                  How to Apply
                </div>
                <ol className="space-y-2 text-sm text-[#141715]/80">
                  <li className="flex items-start gap-2.5">
                    <span className="w-5 h-5 rounded-full bg-[#0B3B2B] text-[#F9F6F0] text-[11px] font-bold flex items-center justify-center shrink-0 mt-0.5 tabular-nums">
                      1
                    </span>
                    <span>
                      Touch <strong className="text-[#141715]">{selectedBase.name}</strong> onto clean, moisturized pulse points ({isCustomMode ? 'wrists & behind ears' : preset.pulsePoints.toLowerCase()}).
                    </span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <span className="w-5 h-5 rounded-full bg-[#0B3B2B] text-[#F9F6F0] text-[11px] font-bold flex items-center justify-center shrink-0 mt-0.5 tabular-nums">
                      2
                    </span>
                    <span>
                      Allow <strong>60 seconds</strong> for the oil to settle—do not rub your wrists together, so delicate top notes stay intact.
                    </span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <span className="w-5 h-5 rounded-full bg-[#B68D40] text-[#FFFFFF] text-[11px] font-bold flex items-center justify-center shrink-0 mt-0.5 tabular-nums">
                      3
                    </span>
                    <span>
                      Layer <strong className="text-[#141715]">{selectedTop.name}</strong> directly over or slightly above the base oil ({insights.ratioLabel} ratio).
                    </span>
                  </li>
                </ol>
              </div>
            </div>

            {/* Action Area */}
            <div className="space-y-2.5 pt-4 border-t border-[#141715]/10">
              <button
                type="button"
                disabled={!baseVariant || !topVariant}
                onClick={(e) => handleAddDuo(e.currentTarget)}
                className="btn-primary w-full tabular-nums"
              >
                {duoAdded ? (
                  <>
                    <Check className="w-4 h-4 text-[#D4AF63]" />
                    <span>Added Duo to Bag</span>
                  </>
                ) : (
                  <>
                    <ShoppingBag className="w-4 h-4" />
                    <span>Add Layered Duo · {formatINR(duoTotal)}</span>
                  </>
                )}
              </button>
              {/* Save & Share Custom Blend Controls */}
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setBlendNameInput(activeBlendTitle);
                    setShowSaveInput((prev) => !prev);
                    setShowSharePanel(false);
                  }}
                  className={`min-h-[42px] px-3 rounded-lg border text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                    saveFeedback || isCurrentBlendSaved
                      ? 'bg-[#FFFDF7] border-[#D4AF63] text-[#7A5A1A]'
                      : 'bg-[#F9F6F0] border-[#141715]/15 text-[#141715] hover:border-[#0B3B2B]'
                  }`}
                >
                  {saveFeedback || isCurrentBlendSaved ? (
                    <BookmarkCheck className="w-4 h-4 shrink-0" />
                  ) : (
                    <Bookmark className="w-4 h-4 shrink-0" />
                  )}
                  <span>
                    {saveFeedback || (isCurrentBlendSaved ? 'Saved Blend' : 'Save Blend')}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={handleShareClick}
                  className={`min-h-[42px] px-3 rounded-lg border text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                    copiedId === 'current'
                      ? 'bg-[#FFFDF7] border-[#D4AF63] text-[#7A5A1A]'
                      : 'bg-[#F9F6F0] border-[#141715]/15 text-[#141715] hover:border-[#0B3B2B]'
                  }`}
                >
                  {copiedId === 'current' ? (
                    <>
                      <Check className="w-4 h-4 shrink-0" />
                      <span>Link Copied</span>
                    </>
                  ) : (
                    <>
                      <Share2 className="w-4 h-4 shrink-0" />
                      <span>Share Blend</span>
                    </>
                  )}
                </button>
              </div>

              {/* Inline Name & Save Form */}
              {showSaveInput && (
                <form
                  onSubmit={handleSaveCurrentBlend}
                  className="bg-[#F9F6F0] border border-[#D4AF63]/50 rounded-xl p-3 space-y-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <label
                      htmlFor="blend-name-input"
                      className="text-[11px] font-semibold text-[#7A5A1A]"
                    >
                      Name your custom blend
                    </label>
                    <button
                      type="button"
                      onClick={() => setShowSaveInput(false)}
                      aria-label="Cancel saving blend"
                      className="text-[#141715]/50 hover:text-[#141715] cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <div className="flex gap-2">
                    <input
                      id="blend-name-input"
                      type="text"
                      maxLength={60}
                      value={blendNameInput}
                      onChange={(e) => setBlendNameInput(e.target.value)}
                      placeholder={insights.accordName}
                      className="flex-1 min-w-0 px-3 py-2 text-xs rounded-lg bg-[#FFFFFF] border border-[#141715]/15 text-[#141715] focus:outline-none focus:border-[#0B3B2B]"
                    />
                    <button
                      type="submit"
                      className="px-3.5 py-2 rounded-lg bg-[#0B3B2B] text-[#F9F6F0] text-xs font-semibold hover:bg-[#07291E] whitespace-nowrap cursor-pointer"
                    >
                      Save
                    </button>
                  </div>
                </form>
              )}

              {/* Inline Share Options Panel */}
              {showSharePanel && (
                <div className="bg-[#F9F6F0] border border-[#D4AF63]/50 rounded-xl p-3 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-semibold text-[#7A5A1A]">
                      Share &ldquo;{activeBlendTitle}&rdquo;
                    </span>
                    <button
                      type="button"
                      onClick={() => setShowSharePanel(false)}
                      aria-label="Close share options"
                      className="text-[#141715]/50 hover:text-[#141715] cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => handleCopyShareLink(activeShareUrl, 'current')}
                      className="min-h-[38px] px-3 rounded-lg bg-[#FFFFFF] border border-[#141715]/15 hover:border-[#0B3B2B] text-xs font-semibold text-[#141715] inline-flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      {copiedId === 'current' ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-[#0B3B2B]" />
                          <span>Copied!</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" />
                          <span>Copy Link</span>
                        </>
                      )}
                    </button>
                    <a
                      href={whatsappShareHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="min-h-[38px] px-3 rounded-lg bg-[#0B3B2B] text-[#F9F6F0] hover:bg-[#07291E] text-xs font-semibold inline-flex items-center justify-center gap-1.5"
                    >
                      <MessageCircle className="w-3.5 h-3.5 text-[#D4AF63]" />
                      <span>WhatsApp</span>
                    </a>
                  </div>
                </div>
              )}

              <div className="flex items-center justify-between text-xs text-[#141715]/60 px-1">
                <span>
                  {baseVariant?.sizeLabel ?? ''} + {topVariant?.sizeLabel ?? ''}
                </span>
                {isCustomMode && (
                  <button
                    type="button"
                    onClick={() => handleSelectOccasion(activeOccasion)}
                    className="text-[#0B3B2B] font-semibold hover:underline cursor-pointer"
                  >
                    Reset to {preset.label}
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Saved Custom Blends Shelf */}
        {savedBlends.length > 0 && (
          <div className="bg-[#07291E]/75 border border-[#D4AF63]/30 rounded-2xl p-5 sm:p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <BookmarkCheck className="w-4 h-4 text-[#D4AF63]" />
                <h3 className="font-display text-2xl font-semibold text-[#F9F6F0]">
                  Your Saved Blends ({savedBlends.length})
                </h3>
              </div>
              <span className="text-xs text-[#F9F6F0]/65">
                Tap a blend to load it back into the studio
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {savedBlends.map((blend) => {
                const blendUrl = buildBlendShareUrl(
                  blend.baseId,
                  blend.topId,
                  blend.baseSizeId,
                  blend.topSizeId,
                  blend.name,
                );
                const isCopied = copiedId === blend.id;
                return (
                  <div
                    key={blend.id}
                    className="bg-[#F9F6F0] text-[#141715] rounded-xl border border-[#D4AF63]/35 p-3.5 flex flex-col justify-between gap-3"
                  >
                    <button
                      type="button"
                      onClick={() => handleLoadBlend(blend)}
                      className="text-left group cursor-pointer"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-display text-xl font-semibold text-[#141715] group-hover:text-[#0B3B2B] truncate">
                          {blend.name}
                        </span>
                        <span className="text-[11px] font-semibold text-[#7A5A1A] tabular-nums shrink-0">
                          {blend.ratioLabel}
                        </span>
                      </div>
                      <p className="text-xs text-[#141715]/70 mt-0.5 truncate">
                        {blend.baseName} + {blend.topName}
                      </p>
                    </button>

                    <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#141715]/10">
                      <button
                        type="button"
                        onClick={() => handleLoadBlend(blend)}
                        className="text-xs font-semibold text-[#0B3B2B] hover:underline cursor-pointer"
                      >
                        Load Blend
                      </button>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => handleCopyShareLink(blendUrl, blend.id)}
                          aria-label={`Copy share link for ${blend.name}`}
                          className="w-8 h-8 rounded-lg flex items-center justify-center text-[#141715]/70 hover:bg-[#F1ECE1] hover:text-[#0B3B2B] cursor-pointer"
                        >
                          {isCopied ? (
                            <Check className="w-3.5 h-3.5 text-[#0B3B2B]" />
                          ) : (
                            <Share2 className="w-3.5 h-3.5" />
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setSavedBlends((prev) => prev.filter((b) => b.id !== blend.id))
                          }
                          aria-label={`Delete saved blend ${blend.name}`}
                          className="w-8 h-8 rounded-lg flex items-center justify-center text-[#141715]/55 hover:bg-[#FEE2E2]/60 hover:text-[#991B1B] cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
