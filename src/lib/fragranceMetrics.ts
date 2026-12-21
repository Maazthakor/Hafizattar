import type { ProductDTO } from '../types/store';

export type RatingLevel = 1 | 2 | 3 | 4;

export interface PerformanceTierInfo {
  level: RatingLevel;
  label: string;
  range: string;
  description: string;
}

export const SILLAGE_TIERS: PerformanceTierInfo[] = [
  {
    level: 1,
    label: 'Intimate',
    range: 'Skin-close',
    description: 'Stays close to your personal space—ideal for quiet offices, prayer, and close conversation.',
  },
  {
    level: 2,
    label: 'Moderate',
    range: 'Arm’s length',
    description: 'Leaves a refined, noticeable halo as you move without overpowering the room.',
  },
  {
    level: 3,
    label: 'Heavy',
    range: '6+ ft trail',
    description: 'Projects confidently across a room with a rich trail suited for evenings and gatherings.',
  },
  {
    level: 4,
    label: 'Enormous',
    range: 'Room-filling',
    description: 'Commanding presence from a single swipe—built for majlis, weddings, and cool nights.',
  },
];

export const LONGEVITY_TIERS: PerformanceTierInfo[] = [
  {
    level: 1,
    label: 'Moderate',
    range: '3–5 hrs',
    description: 'Soft, refreshing wear that stays pleasant for a half-day; easy to reapply on the go.',
  },
  {
    level: 2,
    label: 'Long Lasting',
    range: '6–8 hrs',
    description: 'Carries smoothly through a full workday on moisturized skin and even longer on collars.',
  },
  {
    level: 3,
    label: 'Very Long',
    range: '9–12 hrs',
    description: 'Concentrated alcohol-free oil that clings from morning till late evening.',
  },
  {
    level: 4,
    label: 'Eternal',
    range: '12+ hrs',
    description: 'Deep resinous base notes that linger past midnight on skin and until the next day on fabric.',
  },
];

export interface ScentPerformance {
  sillageLevel: RatingLevel;
  longevityLevel: RatingLevel;
  sillage: PerformanceTierInfo;
  longevity: PerformanceTierInfo;
  skinHours: string;
  fabricHours: string;
}

function clampLevel(value: number): RatingLevel {
  if (value <= 1) return 1;
  if (value >= 4) return 4;
  return Math.round(value) as RatingLevel;
}

export function getScentPerformance(product: ProductDTO): ScentPerformance {
  const intensity = (product.intensity || '').toLowerCase();
  const haystack = `${product.categoryName} ${product.fragranceFamily} ${product.name} ${product.baseNotes}`.toLowerCase();

  const isHeavyFamily =
    haystack.includes('oud') ||
    haystack.includes('black musk') ||
    haystack.includes('amber') ||
    haystack.includes('saffron') ||
    haystack.includes('agarwood');
  const isResinousBase =
    haystack.includes('sandal') ||
    haystack.includes('benzoin') ||
    haystack.includes('tonka') ||
    haystack.includes('ambergris') ||
    haystack.includes('cedar');
  const isAiryFamily =
    haystack.includes('fresh') ||
    haystack.includes('neroli') ||
    haystack.includes('bergamot') ||
    haystack.includes('mitti');

  let sillageBase = 2;
  let longevityBase = 2;

  if (intensity.includes('intense') || intensity.includes('strong')) {
    sillageBase = isHeavyFamily ? 4 : 3;
    longevityBase = isHeavyFamily ? 4 : 3;
  } else if (intensity.includes('mild') || intensity.includes('soft') || intensity.includes('light')) {
    sillageBase = isAiryFamily ? 1 : 2;
    longevityBase = isResinousBase ? 3 : isAiryFamily ? 2 : 2;
  } else {
    // Balanced
    sillageBase = isHeavyFamily ? 3 : 2;
    longevityBase = isHeavyFamily || isResinousBase ? 3 : 2;
  }

  // Respect explicit longevity hours if entered in Shopkeeper dashboard
  if (product.longevity) {
    const match = product.longevity.match(/(\d+)/);
    if (match) {
      const hrs = Number(match[1]);
      if (hrs >= 12) longevityBase = 4;
      else if (hrs >= 9) longevityBase = 3;
      else if (hrs >= 6) longevityBase = 2;
      else longevityBase = 1;
    }
  }

  const sillageLevel = clampLevel(sillageBase);
  const longevityLevel = clampLevel(longevityBase);

  const sillage = SILLAGE_TIERS[sillageLevel - 1];
  const longevity = LONGEVITY_TIERS[longevityLevel - 1];

  const skinHours = product.longevity?.trim() || longevity.range;
  const fabricHoursMap: Record<RatingLevel, string> = {
    1: '6–8 hrs',
    2: '10–14 hrs',
    3: '16–24 hrs',
    4: '24–36+ hrs',
  };

  return {
    sillageLevel,
    longevityLevel,
    sillage,
    longevity,
    skinHours,
    fabricHours: fabricHoursMap[longevityLevel],
  };
}
