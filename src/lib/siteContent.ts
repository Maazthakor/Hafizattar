// Website words, photos and links that the shopkeeper edits in the Website Editor.
// Stored as one JSON object in shop_settings.site_content; anything not stored
// falls back to the defaults below. Used by both the storefront and the server.
import { BLOG_POSTS, type BlogPost } from '../data/blogPosts.ts';

export type NavLinkKey = 'collection' | 'finder' | 'gifts' | 'community' | 'admin';
export const NAV_LINK_KEYS: NavLinkKey[] = ['collection', 'finder', 'gifts', 'community', 'admin'];

export interface SiteLink {
  label: string;
  url: string;
}

export interface ScentTile {
  label: string;
  description: string;
  filter: string;
}

export interface OccasionText {
  label: string;
  mood: string;
  pulsePoints: string;
}

export interface SiteContent {
  logoImageUrl: string;
  headerLinks: SiteLink[];
  hiddenNavLinks: NavLinkKey[];
  showSoundToggle: boolean;
  showAccentToggle: boolean;
  heroImageUrl: string;
  showHeroEyebrow: boolean;
  showHeroSecondaryButton: boolean;
  showHeroHighlights: boolean;
  trustItems: string[];
  showBestSellers: boolean;
  bestSellersEyebrow: string;
  bestSellersTitle: string;
  showScentTiles: boolean;
  scentTitle: string;
  scentTiles: ScentTile[];
  whyTitle: string;
  collectionEyebrow: string;
  collectionTitle: string;
  searchPlaceholder: string;
  emptyShopMessage: string;
  noMatchMessage: string;
  showLayeringGuide: boolean;
  layeringEyebrow: string;
  layeringTitle: string;
  layeringIntro: string;
  layeringOccasions: OccasionText[];
  showGiftSection: boolean;
  giftEyebrow: string;
  giftTitle: string;
  giftBody: string;
  giftImageUrl: string;
  showReviews: boolean;
  reviewsTitle: string;
  reviewsEmptyText: string;
  showCommunity: boolean;
  communityEyebrow: string;
  communityTitle: string;
  communityButtonText: string;
  communityWhatsappMessage: string;
  showAskForm: boolean;
  askTitle: string;
  askSubtitle: string;
  footerExploreTitle: string;
  footerLinks: SiteLink[];
  showNewsletter: boolean;
  showHelpChat: boolean;
  helpChatLabel: string;
  whatsappButtonLabel: string;
  whatsappMessage: string;
  blogTitle: string;
  blogIntro: string;
  blogPosts: BlogPost[];
  policyEffectiveDate: string;
  policyRefundText: string;
  policyShippingText: string;
  policyPrivacyText: string;
  policyTermsText: string;
  seoTitle: string;
  seoDescription: string;
}

export type SiteContentKey = keyof SiteContent;

export const HEADER_LINK_LIMIT = 3;
export const FOOTER_LINK_LIMIT = 8;
export const SCENT_TILE_LIMIT = 8;
export const TRUST_ITEM_LIMIT = 6;
export const BLOG_POST_LIMIT = 30;
/** Longest accepted data: URI, about 2 MB of image. */
export const IMAGE_CHAR_LIMIT = 2_800_000;

type Cleaner<T> = (value: unknown) => T | undefined;

interface Field<T> {
  name: string;
  fallback: () => T;
  clean: Cleaner<T>;
}

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

const str = (v: unknown, max: number): string => (typeof v === 'string' ? v.trim().slice(0, max) : '');

export function isSafeLinkUrl(url: string): boolean {
  if (url.length > 500 || url.includes('\\')) return false;
  return (
    /^(https?:\/\/|mailto:|tel:)\S+$/i.test(url) || /^\/(?!\/)\S*$/.test(url) || /^#[\w-]*$/.test(url)
  );
}

export function isAcceptedImage(value: string): boolean {
  if (value.startsWith('data:')) {
    return (
      value.length <= IMAGE_CHAR_LIMIT &&
      /^data:image\/(png|jpe?g|webp);base64,[A-Za-z0-9+/]+={0,2}$/.test(value)
    );
  }
  if (/^https?:\/\/\S+$/i.test(value)) return value.length <= 1000;
  // The public address the server hands out in place of an uploaded photo.
  if (/^\/api\/site-media\/(hero|gift|logo)\?v=[0-9a-f]+$/.test(value)) return true;
  return value.length <= 500 && /^\/assets\/[\w/.-]+$/.test(value) && !value.includes('..');
}

function textField(name: string, fallback: string, max: number): Field<string> {
  return {
    name,
    fallback: () => fallback,
    clean: (v) => (typeof v === 'string' ? v.trim().slice(0, max) : undefined),
  };
}

function flagField(name: string, fallback: boolean): Field<boolean> {
  return { name, fallback: () => fallback, clean: (v) => (typeof v === 'boolean' ? v : undefined) };
}

function imageField(name: string): Field<string> {
  return {
    name,
    fallback: () => '',
    clean: (v) => {
      if (typeof v !== 'string') return undefined;
      const s = v.trim();
      return !s || isAcceptedImage(s) ? s : undefined;
    },
  };
}

function linksField(name: string, limit: number): Field<SiteLink[]> {
  return {
    name,
    fallback: () => [],
    clean: (v) => {
      if (!Array.isArray(v)) return undefined;
      const links: SiteLink[] = [];
      for (const item of v) {
        if (!isRecord(item)) return undefined;
        const label = str(item.label, 40);
        const url = str(item.url, 500);
        if (!label && !url) continue;
        if (!label || !isSafeLinkUrl(url)) return undefined;
        links.push({ label, url });
      }
      return links.slice(0, limit);
    },
  };
}

const DEFAULT_TRUST_ITEMS = ['Alcohol-free', 'Secure payment'];

const DEFAULT_SCENT_TILES: ScentTile[] = [
  { label: 'Oud', description: 'Woody & rich', filter: 'Oud' },
  { label: 'Musk', description: 'Clean & soft', filter: 'Musk' },
  { label: 'Rose', description: 'Floral & classic', filter: 'Rose' },
  { label: 'Floral', description: 'Fresh petals', filter: 'Floral' },
  { label: 'Gift Sets', description: 'Boxes & samples', filter: 'gift-sets' },
];

export const DEFAULT_OCCASIONS: OccasionText[] = [
  {
    label: 'Evening & Majlis',
    mood: 'Smoky resinous depth softened by a clean, luminous skin halo.',
    pulsePoints: 'Warm wrists, behind the ears, and collar edge',
  },
  {
    label: 'Daily Elegance',
    mood: 'Calm, crisp refinement suited for the office and warm afternoons.',
    pulsePoints: 'Inner wrists and base of the throat',
  },
  {
    label: 'Jummah & Nikah',
    mood: 'Classic ceremonial radiance balancing rich agarwood with dewy petals.',
    pulsePoints: 'Wrists, nape of the neck, and a light touch on cotton or silk cuffs',
  },
  {
    label: 'Saffron & Dusk',
    mood: 'Warm spice and dark musk engineered for cool nights and festive gatherings.',
    pulsePoints: 'Inner elbows, chest, and behind both ears',
  },
];

function cleanPosts(v: unknown): BlogPost[] | undefined {
  if (!Array.isArray(v) || v.length > BLOG_POST_LIMIT) return undefined;
  const slugs = new Set<string>();
  const posts: BlogPost[] = [];
  for (const item of v) {
    if (!isRecord(item)) return undefined;
    const slug = str(item.slug, 80);
    const title = str(item.title, 120);
    if (!title || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) || slugs.has(slug)) return undefined;
    slugs.add(slug);
    const sections = (Array.isArray(item.sections) ? item.sections : [])
      .filter(isRecord)
      .slice(0, 40)
      .map((section) => ({
        heading: str(section.heading, 160),
        paragraphs: (Array.isArray(section.paragraphs) ? section.paragraphs : [])
          .map((p) => str(p, 3000))
          .filter(Boolean)
          .slice(0, 40),
      }));
    posts.push({
      slug,
      title,
      description: str(item.description, 300),
      category: str(item.category, 40),
      readTime: str(item.readTime, 30),
      publishedDate: str(item.publishedDate, 20),
      sections,
    });
  }
  return posts;
}

const FIELDS: { [K in SiteContentKey]: Field<SiteContent[K]> } = {
  logoImageUrl: imageField('Header logo'),
  headerLinks: linksField('Header menu links', HEADER_LINK_LIMIT),
  hiddenNavLinks: {
    name: 'Hidden menu links',
    fallback: () => [],
    clean: (v) =>
      Array.isArray(v) ? NAV_LINK_KEYS.filter((key) => v.includes(key)) : undefined,
  },
  showSoundToggle: flagField('Sound button', true),
  showAccentToggle: flagField('Colour theme button', true),

  heroImageUrl: imageField('Top banner photo'),
  showHeroEyebrow: flagField('Small line above headline', false),
  showHeroSecondaryButton: flagField('Second button', false),
  showHeroHighlights: flagField('Highlights line', false),
  trustItems: {
    name: 'Promise strip',
    fallback: () => [...DEFAULT_TRUST_ITEMS],
    clean: (v) =>
      Array.isArray(v)
        ? v.map((item) => str(item, 60)).filter(Boolean).slice(0, TRUST_ITEM_LIMIT)
        : undefined,
  },

  showBestSellers: flagField('Best sellers', true),
  bestSellersEyebrow: textField('Best sellers small heading', '', 60),
  bestSellersTitle: textField('Best sellers heading', 'Best Sellers', 80),

  showScentTiles: flagField('Scent boxes', true),
  scentTitle: textField('Scent boxes heading', 'Shop by Scent', 80),
  scentTiles: {
    name: 'Scent boxes',
    fallback: () => DEFAULT_SCENT_TILES.map((tile) => ({ ...tile })),
    clean: (v) =>
      Array.isArray(v)
        ? v
            .filter(isRecord)
            .map((tile) => ({
              label: str(tile.label, 30),
              description: str(tile.description, 60),
              filter: str(tile.filter, 40) || str(tile.label, 30),
            }))
            .filter((tile) => tile.label)
            .slice(0, SCENT_TILE_LIMIT)
        : undefined,
  },

  whyTitle: textField('"Why us" heading', '', 80),

  collectionEyebrow: textField('Collection small heading', 'Shop by Fragrance', 60),
  collectionTitle: textField('Collection heading', 'Artisanal Attar Collection', 100),
  searchPlaceholder: textField('Search box hint', 'Search oud, musk, rose, notes...', 80),
  emptyShopMessage: textField('Empty shop message', 'New attars are on the way. Please check back soon.', 200),
  noMatchMessage: textField('No search results message', 'No attars match. Try Oud or Musk.', 160),

  showLayeringGuide: flagField('Layering guide', true),
  layeringEyebrow: textField('Layering small heading', "Perfumer's Layering Guide", 60),
  layeringTitle: textField('Layering heading', 'Compose Your Signature Oud & Musk Ritual', 120),
  layeringIntro: textField(
    'Layering introduction',
    'In traditional Arabic perfumery, concentrated alcohol-free oils bloom richest when layered. Pair a grounding base with a luminous finishing oil to craft a lasting personal trail.',
    400,
  ),
  layeringOccasions: {
    name: 'Layering occasions',
    fallback: () => DEFAULT_OCCASIONS.map((o) => ({ ...o })),
    clean: (v) =>
      Array.isArray(v)
        ? DEFAULT_OCCASIONS.map((base, i) => {
            const item: Record<string, unknown> = isRecord(v[i]) ? v[i] : {};
            return {
              label: str(item.label, 40) || base.label,
              mood: str(item.mood, 200) || base.mood,
              pulsePoints: str(item.pulsePoints, 160) || base.pulsePoints,
            };
          })
        : undefined,
  },

  showGiftSection: flagField('Gift sets', true),
  giftEyebrow: textField('Gift sets small heading', 'Velvet Coffrets & Discovery Packs', 80),
  giftTitle: textField('Gift sets heading', 'Curated Gift Sets & Copper-Deg Heritage', 120),
  giftBody: textField(
    'Gift sets text',
    'Every {shop} oil is bottled without synthetic alcohol or harsh fixatives. Begin with a 3ml discovery vial or gift our emerald velvet coffret complete with hand-cut crystal flacons and a carved brass applicator wand.',
    600,
  ),
  giftImageUrl: imageField('Gift sets photo'),

  showReviews: flagField('Customer reviews', true),
  reviewsTitle: textField('Reviews heading', 'Customer Reviews', 80),
  reviewsEmptyText: textField(
    'No reviews message',
    'Verified customer reviews will appear here as orders are reviewed and approved.',
    200,
  ),

  showCommunity: flagField('Community', true),
  communityEyebrow: textField('Community small heading', 'Atelier Majlis', 60),
  communityTitle: textField('Community heading', 'Batch Releases & Fragrance Community', 120),
  communityButtonText: textField('Community button', 'Join WhatsApp Community', 60),
  communityWhatsappMessage: textField(
    'Community WhatsApp message',
    'Assalamu Alaikum! Please invite me to the {shop} Fragrance Community WhatsApp broadcast.',
    300,
  ),
  showAskForm: flagField('Question form', true),
  askTitle: textField('Question form heading', 'Ask Our Master Perfumer', 80),
  askSubtitle: textField(
    'Question form hint',
    'Ask about oud layering, skin longevity, or gifting recommendations.',
    160,
  ),

  footerExploreTitle: textField('Footer links heading', 'Explore', 40),
  footerLinks: linksField('Footer links', FOOTER_LINK_LIMIT),
  showNewsletter: flagField('Newsletter sign-up', true),
  showHelpChat: flagField('Help chat button', true),
  helpChatLabel: textField('Help chat button label', 'Help Chat', 30),
  whatsappButtonLabel: textField('WhatsApp button label', 'WhatsApp', 30),
  whatsappMessage: textField(
    'WhatsApp message',
    'Assalamu Alaikum {shop}, I would like fragrance advice or help with an order.',
    300,
  ),

  blogTitle: textField('Guides heading', 'Attar Guides & Care', 80),
  blogIntro: textField(
    'Guides introduction',
    'Simple, practical notes on choosing, wearing, and caring for alcohol-free attar oils.',
    300,
  ),
  blogPosts: {
    name: 'Guides',
    fallback: () => structuredClone(BLOG_POSTS),
    clean: cleanPosts,
  },

  policyEffectiveDate: textField('Policy date', 'December 2026', 40),
  policyRefundText: textField('Refund policy', '', 20000),
  policyShippingText: textField('Shipping policy', '', 20000),
  policyPrivacyText: textField('Privacy policy', '', 20000),
  policyTermsText: textField('Terms', '', 20000),

  seoTitle: textField('Google title', '', 120),
  seoDescription: textField('Google description', '', 200),
};

const KEYS = Object.keys(FIELDS) as SiteContentKey[];

/** Stored content laid over the defaults. Always returns every field. */
export function resolveSiteContent(raw: unknown): SiteContent {
  const source = isRecord(raw) ? raw : {};
  const out: Record<string, unknown> = {};
  for (const key of KEYS) {
    const field = FIELDS[key] as Field<unknown>;
    const cleaned = key in source ? field.clean(source[key]) : undefined;
    out[key] = cleaned ?? field.fallback();
  }
  return out as unknown as SiteContent;
}

/** Keeps the valid fields of an incoming update and names the ones that were refused. */
export function sanitizeSiteContent(raw: unknown): { content: Partial<SiteContent>; rejected: string[] } {
  const content: Record<string, unknown> = {};
  const rejected: string[] = [];
  if (!isRecord(raw)) return { content, rejected: ['Website content'] };
  for (const key of KEYS) {
    if (!(key in raw)) continue;
    const field = FIELDS[key] as Field<unknown>;
    const cleaned = field.clean(raw[key]);
    if (cleaned === undefined) rejected.push(field.name);
    else content[key] = cleaned;
  }
  return { content: content as Partial<SiteContent>, rejected };
}

/** Only what differs from the defaults, so untouched text keeps following them. */
export function compactSiteContent(content: SiteContent): Partial<SiteContent> {
  const out: Record<string, unknown> = {};
  for (const key of KEYS) {
    const fallback = (FIELDS[key] as Field<unknown>).fallback();
    if (JSON.stringify(content[key]) !== JSON.stringify(fallback)) out[key] = content[key];
  }
  return out as Partial<SiteContent>;
}

export function fillShopName(text: string, shopName: string): string {
  return text.replaceAll('{shop}', shopName);
}

/** "## Heading" starts a section; a blank line starts a new paragraph. */
export function textToSections(text: string): BlogPost['sections'] {
  const sections: BlogPost['sections'] = [];
  let current: BlogPost['sections'][number] = { heading: '', paragraphs: [] };
  let block: string[] = [];
  const endParagraph = () => {
    const paragraph = block.join('\n').trim();
    if (paragraph) current.paragraphs.push(paragraph);
    block = [];
  };
  const endSection = () => {
    endParagraph();
    if (current.heading || current.paragraphs.length > 0) sections.push(current);
  };
  for (const line of text.replace(/\r\n?/g, '\n').split('\n')) {
    const heading = line.match(/^##\s+(.*)$/);
    if (heading) {
      endSection();
      current = { heading: heading[1].trim(), paragraphs: [] };
    } else if (!line.trim()) {
      endParagraph();
    } else {
      block.push(line);
    }
  }
  endSection();
  return sections;
}

export function sectionsToText(sections: BlogPost['sections']): string {
  return sections
    .map((section) =>
      [section.heading ? `## ${section.heading}` : '', ...section.paragraphs].filter(Boolean).join('\n\n'),
    )
    .join('\n\n');
}

export function uniqueSlug(title: string, taken: Iterable<string>): string {
  const used = new Set(taken);
  const base =
    title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 70)
      .replace(/-+$/g, '') || 'guide';
  let slug = base;
  for (let n = 2; used.has(slug); n += 1) slug = `${base}-${n}`;
  return slug;
}
