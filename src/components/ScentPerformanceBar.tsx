import { useEffect, useState } from 'react';
import { Clock, Wind } from 'lucide-react';
import {
  getScentPerformance,
  LONGEVITY_TIERS,
  SILLAGE_TIERS,
  type PerformanceTierInfo,
  type RatingLevel,
} from '../lib/fragranceMetrics';
import type { ProductDTO } from '../types/store';

interface ScentPerformanceBarProps {
  product: ProductDTO;
  variant?: 'compact' | 'detailed';
}

function SegmentedBar({
  tiers,
  actualLevel,
  activeLevel,
  onSelect,
  ariaLabel,
  compact = false,
}: {
  tiers: PerformanceTierInfo[];
  actualLevel: RatingLevel;
  activeLevel: RatingLevel;
  onSelect: (level: RatingLevel) => void;
  ariaLabel: string;
  compact?: boolean;
}) {
  return (
    <div
      role="group"
      aria-label={ariaLabel}
      className={`grid grid-cols-4 ${compact ? 'gap-1' : 'gap-1.5'}`}
    >
      {tiers.map((tier) => {
        const filled = tier.level <= actualLevel;
        const isPreview = tier.level === activeLevel && activeLevel !== actualLevel;
        const isActual = tier.level === actualLevel;
        return (
          <button
            key={tier.level}
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onSelect(tier.level);
            }}
            onMouseEnter={() => onSelect(tier.level)}
            title={`${tier.label} (${tier.range})`}
            aria-label={`${ariaLabel}: ${tier.label} (${tier.range})${isActual ? ' — actual rating' : ''}`}
            aria-pressed={tier.level === activeLevel}
            className={`group/seg relative rounded-full transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0B3B2B] ${
              compact ? 'h-2 py-0' : 'h-2.5'
            } ${
              filled
                ? 'bg-gradient-to-r from-[#0B3B2B] to-[#B68D40]'
                : isPreview
                ? 'bg-[#D4AF63]/55'
                : 'bg-[#E5DEC9] hover:bg-[#D4AF63]/45'
            } ${isPreview ? 'ring-1 ring-[#7A5A1A]' : ''}`}
          />
        );
      })}
    </div>
  );
}

export function ScentPerformanceBar({
  product,
  variant = 'compact',
}: ScentPerformanceBarProps) {
  const perf = getScentPerformance(product);
  const [inspectMetric, setInspectMetric] = useState<'sillage' | 'longevity' | null>(null);
  const [previewSillage, setPreviewSillage] = useState<RatingLevel>(perf.sillageLevel);
  const [previewLongevity, setPreviewLongevity] = useState<RatingLevel>(perf.longevityLevel);
  const [wearSurface, setWearSurface] = useState<'skin' | 'fabric'>('skin');

  useEffect(() => {
    setInspectMetric(null);
    setPreviewSillage(perf.sillageLevel);
    setPreviewLongevity(perf.longevityLevel);
    setWearSurface('skin');
  }, [product.id, perf.sillageLevel, perf.longevityLevel]);

  const activeSillage = SILLAGE_TIERS[previewSillage - 1];
  const activeLongevity = LONGEVITY_TIERS[previewLongevity - 1];

  if (variant === 'compact') {
    const inspectedInfo =
      inspectMetric === 'sillage'
        ? activeSillage
        : inspectMetric === 'longevity'
        ? activeLongevity
        : null;

    return (
      <div
        className="mt-3 pt-2.5 border-t border-[#141715]/8 space-y-1.5"
        onMouseLeave={() => {
          setInspectMetric(null);
          setPreviewSillage(perf.sillageLevel);
          setPreviewLongevity(perf.longevityLevel);
        }}
      >
        <div className="grid grid-cols-2 gap-3">
          {/* Sillage */}
          <div className="space-y-1">
            <div className="flex items-center justify-between gap-1 text-[11px] leading-none">
              <span className="inline-flex items-center gap-1 text-[#141715]/60 font-medium">
                <Wind className="w-3 h-3 text-[#7A5A1A]" />
                Sillage
              </span>
              <span className="font-semibold text-[#0B3B2B] truncate">
                {inspectMetric === 'sillage' ? activeSillage.label : perf.sillage.label}
              </span>
            </div>
            <SegmentedBar
              tiers={SILLAGE_TIERS}
              actualLevel={perf.sillageLevel}
              activeLevel={previewSillage}
              ariaLabel={`Sillage rating for ${product.name}`}
              compact
              onSelect={(level) => {
                setInspectMetric('sillage');
                setPreviewSillage(level);
              }}
            />
          </div>

          {/* Longevity */}
          <div className="space-y-1">
            <div className="flex items-center justify-between gap-1 text-[11px] leading-none">
              <span className="inline-flex items-center gap-1 text-[#141715]/60 font-medium">
                <Clock className="w-3 h-3 text-[#7A5A1A]" />
                Longevity
              </span>
              <span className="font-semibold text-[#0B3B2B] truncate tabular-nums">
                {inspectMetric === 'longevity' ? activeLongevity.range : perf.skinHours}
              </span>
            </div>
            <SegmentedBar
              tiers={LONGEVITY_TIERS}
              actualLevel={perf.longevityLevel}
              activeLevel={previewLongevity}
              ariaLabel={`Longevity rating for ${product.name}`}
              compact
              onSelect={(level) => {
                setInspectMetric('longevity');
                setPreviewLongevity(level);
              }}
            />
          </div>
        </div>

        {inspectedInfo && (
          <p className="text-[11px] text-[#141715]/70 bg-[#F9F6F0] border border-[#141715]/10 rounded-md px-2.5 py-1.5 leading-snug">
            <strong className="text-[#0B3B2B]">{inspectedInfo.label}</strong> ({inspectedInfo.range}):{' '}
            {inspectedInfo.description}
          </p>
        )}
      </div>
    );
  }

  // Detailed interactive view for ProductDetailModal
  const displayLongevityHours = wearSurface === 'skin' ? perf.skinHours : perf.fabricHours;
  const isPreviewingSillage = previewSillage !== perf.sillageLevel;
  const isPreviewingLongevity = previewLongevity !== perf.longevityLevel;

  return (
    <div
      className="bg-[#FFFFFF] border border-[#141715]/10 rounded-xl p-4 sm:p-5 space-y-4"
      onMouseLeave={() => {
        setPreviewSillage(perf.sillageLevel);
        setPreviewLongevity(perf.longevityLevel);
      }}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="text-xs font-semibold uppercase tracking-wider text-[#7A5A1A]">
          Sillage &amp; Longevity
        </div>
        <div
          role="group"
          aria-label="Wear surface"
          className="inline-flex rounded-lg bg-[#F1ECE1] p-0.5 text-[11px] font-semibold"
        >
          <button
            type="button"
            onClick={() => setWearSurface('skin')}
            aria-pressed={wearSurface === 'skin'}
            className={`min-h-[30px] px-2.5 rounded-md transition-colors cursor-pointer ${
              wearSurface === 'skin'
                ? 'bg-[#FFFFFF] text-[#0B3B2B] shadow-sm'
                : 'text-[#141715]/65 hover:text-[#141715]'
            }`}
          >
            On Skin
          </button>
          <button
            type="button"
            onClick={() => setWearSurface('fabric')}
            aria-pressed={wearSurface === 'fabric'}
            className={`min-h-[30px] px-2.5 rounded-md transition-colors cursor-pointer ${
              wearSurface === 'fabric'
                ? 'bg-[#FFFFFF] text-[#0B3B2B] shadow-sm'
                : 'text-[#141715]/65 hover:text-[#141715]'
            }`}
          >
            On Fabric
          </button>
        </div>
      </div>

      {/* Sillage Control */}
      <div className="space-y-2">
        <div className="flex items-baseline justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#141715]">
            <Wind className="w-4 h-4 text-[#0B3B2B]" />
            Sillage &amp; Projection
          </span>
          <span className="text-xs font-semibold text-[#0B3B2B]">
            {activeSillage.label} · {activeSillage.range}
            {isPreviewingSillage ? ' (guide)' : ''}
          </span>
        </div>
        <SegmentedBar
          tiers={SILLAGE_TIERS}
          actualLevel={perf.sillageLevel}
          activeLevel={previewSillage}
          ariaLabel="Sillage rating tiers"
          onSelect={setPreviewSillage}
        />
        <div className="grid grid-cols-4 gap-1 text-[10px] sm:text-[11px] text-[#141715]/55">
          {SILLAGE_TIERS.map((tier) => (
            <button
              key={tier.level}
              type="button"
              onClick={() => setPreviewSillage(tier.level)}
              className={`text-left truncate cursor-pointer transition-colors ${
                tier.level === previewSillage
                  ? 'text-[#0B3B2B] font-semibold'
                  : 'hover:text-[#141715]'
              }`}
            >
              {tier.label}
            </button>
          ))}
        </div>
        <p className="text-xs text-[#141715]/70 leading-relaxed">
          {activeSillage.description}
        </p>
      </div>

      {/* Longevity Control */}
      <div className="space-y-2 pt-3 border-t border-[#141715]/10">
        <div className="flex items-baseline justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#141715]">
            <Clock className="w-4 h-4 text-[#0B3B2B]" />
            Longevity ({wearSurface === 'skin' ? 'Skin' : 'Fabric'})
          </span>
          <span className="text-xs font-semibold text-[#0B3B2B] tabular-nums">
            {isPreviewingLongevity
              ? `${activeLongevity.label} · ${activeLongevity.range} (guide)`
              : `${perf.longevity.label} · ${displayLongevityHours}`}
          </span>
        </div>
        <SegmentedBar
          tiers={LONGEVITY_TIERS}
          actualLevel={perf.longevityLevel}
          activeLevel={previewLongevity}
          ariaLabel="Longevity rating tiers"
          onSelect={setPreviewLongevity}
        />
        <div className="grid grid-cols-4 gap-1 text-[10px] sm:text-[11px] text-[#141715]/55">
          {LONGEVITY_TIERS.map((tier) => (
            <button
              key={tier.level}
              type="button"
              onClick={() => setPreviewLongevity(tier.level)}
              className={`text-left truncate cursor-pointer transition-colors ${
                tier.level === previewLongevity
                  ? 'text-[#0B3B2B] font-semibold'
                  : 'hover:text-[#141715]'
              }`}
            >
              {tier.label}
            </button>
          ))}
        </div>
        <p className="text-xs text-[#141715]/70 leading-relaxed">
          {isPreviewingLongevity
            ? activeLongevity.description
            : wearSurface === 'fabric'
            ? `Alcohol-free oils linger longer on cotton and silk collars—expect ${perf.fabricHours} of soft scent trail.`
            : activeLongevity.description}
        </p>
      </div>
    </div>
  );
}
