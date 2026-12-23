import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ArrowDown, ArrowUp, Plus, Trash2, Upload } from 'lucide-react';
import type { BlogPost } from '../data/blogPosts';
import { authFetch } from '../lib/firebase';
import { compressImageFile, type ImageOutputType } from '../lib/imageUtils';
import {
  BLOG_POST_LIMIT,
  compactSiteContent,
  FOOTER_LINK_LIMIT,
  HEADER_LINK_LIMIT,
  IMAGE_CHAR_LIMIT,
  isSafeLinkUrl,
  resolveSiteContent,
  SCENT_TILE_LIMIT,
  sectionsToText,
  textToSections,
  TRUST_ITEM_LIMIT,
  uniqueSlug,
  type NavLinkKey,
  type SiteContent,
  type SiteLink,
} from '../lib/siteContent';
import type { CategoryDTO, ShopSettingsDTO } from '../types/store';
import { PolicyBody, policyElementToText, POLICY_TEXT_KEYS, type PolicyKey } from './PolicyModal';

/** Settings columns edited here. Contact, delivery and payment fields stay on the Settings tab. */
const BASIC_KEYS = [
  'promoBannerText',
  'headerNavCollection',
  'headerNavFinder',
  'headerNavGifts',
  'headerNavCommunity',
  'headerNavAdmin',
  'headerBagLabel',
  'heroEyebrow',
  'heroHeadline',
  'heroSubheadline',
  'heroCtaText',
  'heroSecondaryCtaText',
  'heroHighlights',
  'footerDescription',
  'footerNewsletterTitle',
  'footerNewsletterSubtitle',
  'footerCopyrightText',
  'footerBottomText',
  'instagramUrl',
  'facebookUrl',
  'youtubeUrl',
  'whyPoint1Title',
  'whyPoint1Body',
  'whyPoint2Title',
  'whyPoint2Body',
  'whyPoint3Title',
  'whyPoint3Body',
  'aboutTitle',
  'aboutBody',
  'aboutLocation',
  'aboutImageUrl',
] as const;

type BasicKey = (typeof BASIC_KEYS)[number];
type TextKey = { [K in keyof SiteContent]: SiteContent[K] extends string ? K : never }[keyof SiteContent];
type FlagKey = { [K in keyof SiteContent]: SiteContent[K] extends boolean ? K : never }[keyof SiteContent];

interface PostDraft extends Omit<BlogPost, 'sections'> {
  body: string;
  isNew: boolean;
}

interface Draft {
  basic: Record<BasicKey, string>;
  content: SiteContent;
  posts: PostDraft[];
}

const SECTIONS = [
  { id: 'header', label: 'Header' },
  { id: 'banner', label: 'Top Banner' },
  { id: 'home', label: 'Home Page' },
  { id: 'footer', label: 'Footer' },
  { id: 'guides', label: 'Guides' },
  { id: 'policies', label: 'Policies' },
  { id: 'about', label: 'About Page' },
  { id: 'google', label: 'Google' },
] as const;

type SectionId = (typeof SECTIONS)[number]['id'];

const MENU: Array<{ key: NavLinkKey; field: BasicKey; fallback: string; opens: string }> = [
  { key: 'collection', field: 'headerNavCollection', fallback: 'Collection', opens: 'your products' },
  { key: 'finder', field: 'headerNavFinder', fallback: 'Fragrance Finder', opens: 'the fragrance finder' },
  { key: 'gifts', field: 'headerNavGifts', fallback: 'Gift Sets', opens: 'the gift sets part' },
  { key: 'community', field: 'headerNavCommunity', fallback: 'Community', opens: 'the community part' },
  { key: 'admin', field: 'headerNavAdmin', fallback: 'Shopkeeper', opens: 'this admin area' },
];

const POLICIES: Array<{ id: PolicyKey; label: string }> = [
  { id: 'refund', label: 'Refunds & Returns' },
  { id: 'shipping', label: 'Shipping' },
  { id: 'privacy', label: 'Privacy' },
  { id: 'terms', label: 'Terms' },
];

const INPUT = 'w-full px-3.5 py-2 text-sm rounded-lg border border-[#141715]/15 bg-[#F9F6F0]';
const SMALL_BUTTON =
  'inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#141715]/15 bg-white text-xs font-semibold text-[#0B3B2B] cursor-pointer hover:bg-[#F1ECE1] disabled:opacity-40 disabled:cursor-default';
const ICON_BUTTON =
  'w-8 h-8 inline-flex items-center justify-center rounded-lg border border-[#141715]/10 bg-white cursor-pointer hover:bg-[#F1ECE1] disabled:opacity-30 disabled:cursor-default';

function draftFrom(settings: ShopSettingsDTO): Draft {
  const content = resolveSiteContent(settings.siteContent);
  return {
    basic: Object.fromEntries(BASIC_KEYS.map((key) => [key, String(settings[key] ?? '')])) as Draft['basic'],
    content,
    posts: content.blogPosts.map(({ sections, ...post }) => ({
      ...post,
      body: sectionsToText(sections),
      isNew: false,
    })),
  };
}

function toBlogPosts(posts: PostDraft[]): BlogPost[] {
  // Existing guides keep their web address; new ones get one from the title.
  const taken = new Set(posts.filter((post) => !post.isNew).map((post) => post.slug));
  return posts.map(({ body, isNew, slug, title, description, category, readTime, publishedDate }) => {
    const address = isNew ? uniqueSlug(title, taken) : slug;
    taken.add(address);
    return { slug: address, title, description, category, readTime, publishedDate, sections: textToSections(body) };
  });
}

/** What needs fixing before saving, in plain words. */
function findProblem(draft: Draft): string {
  if (!draft.basic.heroHeadline.trim()) return 'Top Banner: the headline cannot be empty.';
  const linkGroups: Array<[string, SiteLink[]]> = [
    ['Header', draft.content.headerLinks],
    ['Footer', draft.content.footerLinks],
  ];
  for (const [place, links] of linkGroups) {
    for (const link of links) {
      const label = link.label.trim();
      const url = link.url.trim();
      if (!label && !url) continue;
      if (!label) return `${place}: the link to ${url} needs button words.`;
      if (!isSafeLinkUrl(url)) return `${place}: "${label}" needs an address starting with https://, /, # , mailto: or tel:`;
    }
  }
  for (const key of ['instagramUrl', 'facebookUrl', 'youtubeUrl'] as const) {
    const url = draft.basic[key].trim();
    if (url && !/^https?:\/\/\S+$/i.test(url)) return 'Footer: social links must start with https://';
  }
  if (draft.posts.some((post) => !post.title.trim())) return 'Guides: every guide needs a title.';
  return '';
}

function moveItem<T>(list: T[], from: number, to: number): T[] {
  const next = [...list];
  const [item] = next.splice(from, 1);
  next.splice(to, 0, item);
  return next;
}

const removeItem = <T,>(list: T[], index: number): T[] => list.filter((_, i) => i !== index);
const replaceItem = <T,>(list: T[], index: number, value: T): T[] => list.map((item, i) => (i === index ? value : item));

function Card({ title, hint, children }: { title: string; hint?: string; children: ReactNode }) {
  return (
    <div className="bg-[#FFFFFF] border border-[#141715]/10 rounded-xl p-5 sm:p-6 space-y-4">
      <div>
        <h2 className="font-display text-xl font-semibold text-[#141715]">{title}</h2>
        {hint && <p className="text-xs text-[#141715]/65 mt-0.5">{hint}</p>}
      </div>
      {children}
    </div>
  );
}

function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <label className="block">
      <span className="block text-xs font-semibold text-[#141715]/70 mb-1">{label}</span>
      {children}
      {hint && <span className="block text-[11px] text-[#141715]/55 mt-1">{hint}</span>}
    </label>
  );
}

function RowButtons({
  what,
  index,
  count,
  onMove,
  onRemove,
}: {
  what: string;
  index: number;
  count: number;
  onMove: (from: number, to: number) => void;
  onRemove: (index: number) => void;
}) {
  return (
    <div className="flex items-center gap-1 shrink-0">
      <button type="button" className={ICON_BUTTON} disabled={index === 0} onClick={() => onMove(index, index - 1)} aria-label={`Move ${what} up`}>
        <ArrowUp className="w-3.5 h-3.5" />
      </button>
      <button type="button" className={ICON_BUTTON} disabled={index === count - 1} onClick={() => onMove(index, index + 1)} aria-label={`Move ${what} down`}>
        <ArrowDown className="w-3.5 h-3.5" />
      </button>
      <button type="button" className={`${ICON_BUTTON} text-[#991B1B]`} onClick={() => onRemove(index)} aria-label={`Remove ${what}`}>
        <Trash2 className="w-3.5 h-3.5" />
      </button>
    </div>
  );
}

function ImageField({
  label,
  hint,
  value,
  maxSize,
  outputType = 'image/jpeg',
  onChange,
  onError,
}: {
  label: string;
  hint: string;
  value: string;
  maxSize: number;
  outputType?: ImageOutputType;
  onChange: (value: string) => void;
  onError: (message: string) => void;
}) {
  const [busy, setBusy] = useState(false);

  const pick = async (file: File) => {
    if (!/^image\/(png|jpeg|webp)$/.test(file.type)) {
      onError('Please choose a PNG, JPG or WebP picture.');
      return;
    }
    setBusy(true);
    try {
      const { dataUrl } = await compressImageFile(file, maxSize, 0.82, outputType);
      if (dataUrl.length > IMAGE_CHAR_LIMIT) onError('That picture is too large. Please choose a smaller one.');
      else onChange(dataUrl);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Could not read that picture.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="bg-[#F9F6F0] border border-[#141715]/12 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center gap-4">
      {value ? (
        <img src={value} alt="" className="w-32 h-24 object-contain rounded-lg border border-[#141715]/10 bg-white shrink-0" />
      ) : (
        <div className="w-32 h-24 rounded-lg border border-dashed border-[#141715]/25 bg-white/70 flex items-center justify-center text-[11px] text-center text-[#141715]/50 px-2 shrink-0">
          No picture
        </div>
      )}
      <div className="space-y-2 text-xs">
        <div className="font-semibold text-[#141715]">{label}</div>
        <p className="text-[#141715]/65">{hint}</p>
        <div className="flex flex-wrap items-center gap-2">
          <label className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#0B3B2B] text-white font-semibold cursor-pointer hover:bg-[#092A20]">
            <Upload className="w-3.5 h-3.5" />
            <span>{busy ? 'Preparing…' : value ? 'Change picture' : 'Upload picture'}</span>
            <input
              type="file"
              accept="image/png,image/jpeg,image/webp"
              className="hidden"
              disabled={busy}
              onChange={(e) => {
                const file = e.target.files?.[0];
                e.target.value = '';
                if (file) pick(file);
              }}
            />
          </label>
          {value && (
            <button type="button" onClick={() => onChange('')} className="px-3 py-2 rounded-lg border border-[#991B1B]/30 text-[#991B1B] font-semibold cursor-pointer hover:bg-[#FEE2E2]">
              Remove
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

function LinkList({
  links,
  limit,
  onChange,
}: {
  links: SiteLink[];
  limit: number;
  onChange: (links: SiteLink[]) => void;
}) {
  return (
    <div className="space-y-2">
      {links.map((link, index) => (
        <div key={index} className="flex flex-wrap items-center gap-2">
          <input
            type="text"
            aria-label={`Link ${index + 1} words`}
            placeholder="Words on the link"
            maxLength={40}
            value={link.label}
            onChange={(e) => onChange(replaceItem(links, index, { ...link, label: e.target.value }))}
            className={`${INPUT} sm:w-48`}
          />
          <input
            type="text"
            aria-label={`Link ${index + 1} address`}
            placeholder="https://… or /about"
            maxLength={500}
            value={link.url}
            onChange={(e) => onChange(replaceItem(links, index, { ...link, url: e.target.value }))}
            className={`${INPUT} flex-1 min-w-[180px]`}
          />
          <RowButtons
            what="link"
            index={index}
            count={links.length}
            onMove={(from, to) => onChange(moveItem(links, from, to))}
            onRemove={(i) => onChange(removeItem(links, i))}
          />
        </div>
      ))}
      {links.length < limit && (
        <button type="button" className={SMALL_BUTTON} onClick={() => onChange([...links, { label: '', url: '' }])}>
          <Plus className="w-3.5 h-3.5" /> Add link
        </button>
      )}
    </div>
  );
}

interface WebsiteEditorProps {
  settings: ShopSettingsDTO;
  categories: CategoryDTO[];
  onSaved: () => Promise<void>;
  onDirtyChange: (dirty: boolean) => void;
  showToast: (message: string) => void;
}

export function WebsiteEditor({ settings, categories, onSaved, onDirtyChange, showToast }: WebsiteEditorProps) {
  const [draft, setDraft] = useState<Draft>(() => draftFrom(settings));
  const [dirty, setDirty] = useState(false);
  const dirtyRef = useRef(false);
  const [saving, setSaving] = useState(false);
  const [section, setSection] = useState<SectionId>('header');
  const [openPost, setOpenPost] = useState<number | null>(null);
  const [copying, setCopying] = useState<PolicyKey | null>(null);
  const copyRef = useRef<HTMLDivElement>(null);

  const markDirty = (value: boolean) => {
    dirtyRef.current = value;
    setDirty(value);
    onDirtyChange(value);
  };

  // Fresh data from the server replaces the form only when nothing is waiting to be saved.
  useEffect(() => {
    if (!dirtyRef.current) setDraft(draftFrom(settings));
  }, [settings]);

  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  const change = (next: (current: Draft) => Draft) => {
    setDraft(next);
    if (!dirtyRef.current) markDirty(true);
  };
  const setContent = <K extends keyof SiteContent>(key: K, value: SiteContent[K]) =>
    change((d) => ({ ...d, content: { ...d.content, [key]: value } }));
  const setBasic = (key: BasicKey, value: string) => change((d) => ({ ...d, basic: { ...d.basic, [key]: value } }));
  const setPosts = (posts: PostDraft[]) => change((d) => ({ ...d, posts }));

  // "Copy the standard text": render it out of sight, read it back, put it in the box.
  useEffect(() => {
    if (!copying || !copyRef.current) return;
    setContent(POLICY_TEXT_KEYS[copying], policyElementToText(copyRef.current, settings.shopName.trim()));
    setCopying(null);
  }, [copying]);

  const save = async () => {
    const problem = findProblem(draft);
    if (problem) {
      showToast(problem);
      return;
    }
    setSaving(true);
    try {
      const content: SiteContent = { ...draft.content, blogPosts: toBlogPosts(draft.posts) };
      const res = await authFetch('/api/admin/settings', {
        method: 'PUT',
        body: JSON.stringify({ ...draft.basic, siteContent: compactSiteContent(content) }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        showToast(data.error || 'Could not save. Please try again.');
        return;
      }
      markDirty(false);
      setOpenPost(null);
      await onSaved();
      showToast('Saved. Your website is updated.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not save. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  const textInput = (key: TextKey, label: string, max: number, options: { hint?: string; placeholder?: string } = {}) => (
    <Field label={label} hint={options.hint}>
      <input
        type="text"
        maxLength={max}
        placeholder={options.placeholder}
        value={draft.content[key]}
        onChange={(e) => setContent(key, e.target.value)}
        className={INPUT}
      />
    </Field>
  );
  const textArea = (key: TextKey, label: string, max: number, options: { hint?: string; rows?: number } = {}) => (
    <Field label={label} hint={options.hint}>
      <textarea
        rows={options.rows ?? 2}
        maxLength={max}
        value={draft.content[key]}
        onChange={(e) => setContent(key, e.target.value)}
        className={INPUT}
      />
    </Field>
  );
  const basicInput = (key: BasicKey, label: string, max: number, options: { hint?: string; placeholder?: string } = {}) => (
    <Field label={label} hint={options.hint}>
      <input
        type="text"
        maxLength={max}
        placeholder={options.placeholder}
        value={draft.basic[key]}
        onChange={(e) => setBasic(key, e.target.value)}
        className={INPUT}
      />
    </Field>
  );
  const basicArea = (key: BasicKey, label: string, max: number, options: { hint?: string; rows?: number; placeholder?: string } = {}) => (
    <Field label={label} hint={options.hint}>
      <textarea
        rows={options.rows ?? 2}
        maxLength={max}
        placeholder={options.placeholder}
        value={draft.basic[key]}
        onChange={(e) => setBasic(key, e.target.value)}
        className={INPUT}
      />
    </Field>
  );
  const toggle = (key: FlagKey, label: string) => (
    <label className="inline-flex items-center gap-2 text-xs font-semibold text-[#141715] cursor-pointer">
      <input type="checkbox" checked={draft.content[key]} onChange={(e) => setContent(key, e.target.checked)} />
      <span>{label}</span>
    </label>
  );

  const { content, basic, posts } = draft;
  const shopName = settings.shopName;

  return (
    <div className="space-y-5 max-w-4xl pb-24">
      <div>
        <h1 className="font-display text-3xl font-semibold text-[#141715]">Website Editor</h1>
        <p className="text-xs text-[#141715]/65 mt-1">
          Change the words, pictures, links and pages your customers see. Nothing goes live until you press Save.
        </p>
      </div>

      <div className="flex gap-1.5 overflow-x-auto pb-1">
        {SECTIONS.map((item) => (
          <button
            key={item.id}
            type="button"
            aria-pressed={section === item.id}
            onClick={() => setSection(item.id)}
            className={`px-3.5 py-2 text-xs font-semibold rounded-lg whitespace-nowrap shrink-0 cursor-pointer ${
              section === item.id ? 'bg-[#0B3B2B] text-white' : 'bg-white border border-[#141715]/10 text-[#141715]/75'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      <fieldset disabled={saving} className="space-y-5 min-w-0">
        {section === 'header' && (
          <>
            <Card title="Logo and announcement">
              <ImageField
                label="Logo picture (optional)"
                hint={`Without a logo, your shop name "${shopName}" is shown. Change the name in Settings.`}
                value={content.logoImageUrl}
                maxSize={480}
                outputType="image/png"
                onChange={(value) => setContent('logoImageUrl', value)}
                onError={showToast}
              />
              {basicInput('promoBannerText', 'Announcement bar at the very top', 200, {
                hint: 'Leave empty to hide the bar.',
                placeholder: 'e.g. Free shipping on orders above ₹1,500',
              })}
            </Card>

            <Card title="Menu" hint="Change the words, or untick a button to hide it.">
              {MENU.map((item) => (
                <div key={item.key} className="flex flex-wrap items-end gap-3">
                  <div className="flex-1 min-w-[200px]">
                    {basicInput(item.field, `Button that opens ${item.opens}`, 30, { placeholder: item.fallback })}
                  </div>
                  <label className="inline-flex items-center gap-2 text-xs font-semibold pb-2.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={!content.hiddenNavLinks.includes(item.key)}
                      onChange={(e) =>
                        setContent(
                          'hiddenNavLinks',
                          e.target.checked
                            ? content.hiddenNavLinks.filter((key) => key !== item.key)
                            : [...content.hiddenNavLinks, item.key],
                        )
                      }
                    />
                    <span>Show</span>
                  </label>
                </div>
              ))}
              <p className="text-[11px] text-[#141715]/55">
                If you hide the admin button, you can still open this area from “Shopkeeper Studio” in the footer.
              </p>
              {basicInput('headerBagLabel', 'Shopping bag button', 20, { placeholder: 'Bag' })}
            </Card>

            <Card title="Your own menu links" hint={`Up to ${HEADER_LINK_LIMIT} extra links, for example to Instagram or your About page (/about).`}>
              <LinkList links={content.headerLinks} limit={HEADER_LINK_LIMIT} onChange={(links) => setContent('headerLinks', links)} />
            </Card>

            <Card title="Small buttons">
              <div className="flex flex-wrap gap-6">
                {toggle('showSoundToggle', 'Show the sound on/off button')}
                {toggle('showAccentToggle', 'Show the colour theme button')}
              </div>
            </Card>
          </>
        )}

        {section === 'banner' && (
          <>
            <Card title="Top banner">
              <ImageField
                label="Banner picture"
                hint="A wide photo of your attars or shop. Without one the banner is plain and centred."
                value={content.heroImageUrl}
                maxSize={1600}
                onChange={(value) => setContent('heroImageUrl', value)}
                onError={showToast}
              />
              {basicInput('heroHeadline', 'Big headline', 180)}
              {basicArea('heroSubheadline', 'Text under the headline', 400)}
              {basicInput('heroCtaText', 'Main button', 40, { hint: 'Takes customers to your products.' })}
              <div className="space-y-2">
                {toggle('showHeroEyebrow', 'Show a small line above the headline')}
                {content.showHeroEyebrow && basicInput('heroEyebrow', 'Small line', 120)}
              </div>
              <div className="space-y-2">
                {toggle('showHeroSecondaryButton', 'Show a second button (opens the fragrance finder)')}
                {content.showHeroSecondaryButton && basicInput('heroSecondaryCtaText', 'Second button', 40)}
              </div>
              <div className="space-y-2">
                {toggle('showHeroHighlights', 'Show a highlights line under the buttons')}
                {content.showHeroHighlights &&
                  basicInput('heroHighlights', 'Highlights', 240, { hint: 'Separate items with ·' })}
              </div>
            </Card>

            <Card
              title="Promise strip"
              hint="The short promises under the banner. “Free shipping above ₹…” is added by itself from your delivery settings."
            >
              {content.trustItems.map((item, index) => (
                <div key={index} className="flex items-center gap-2">
                  <input
                    type="text"
                    aria-label={`Promise ${index + 1}`}
                    maxLength={60}
                    value={item}
                    onChange={(e) => setContent('trustItems', replaceItem(content.trustItems, index, e.target.value))}
                    className={INPUT}
                  />
                  <RowButtons
                    what="promise"
                    index={index}
                    count={content.trustItems.length}
                    onMove={(from, to) => setContent('trustItems', moveItem(content.trustItems, from, to))}
                    onRemove={(i) => setContent('trustItems', removeItem(content.trustItems, i))}
                  />
                </div>
              ))}
              {content.trustItems.length < TRUST_ITEM_LIMIT && (
                <button type="button" className={SMALL_BUTTON} onClick={() => setContent('trustItems', [...content.trustItems, ''])}>
                  <Plus className="w-3.5 h-3.5" /> Add promise
                </button>
              )}
            </Card>
          </>
        )}

        {section === 'home' && (
          <>
            <Card title="Best sellers" hint="Shows your most ordered products, or the ones marked as best sellers.">
              {toggle('showBestSellers', 'Show this part')}
              {textInput('bestSellersEyebrow', 'Small heading', 60, { placeholder: 'Automatic: Most Ordered / Featured Selection' })}
              {textInput('bestSellersTitle', 'Heading', 80)}
            </Card>

            <Card title="Shop by scent boxes" hint="Each box filters your products. “Opens” can be a category name, a scent word such as Rose, or gift-sets.">
              {toggle('showScentTiles', 'Show this part')}
              {textInput('scentTitle', 'Heading', 80)}
              <datalist id="scent-filters">
                {categories.map((category) => (
                  <option key={category.id} value={category.name} />
                ))}
                <option value="gift-sets" />
              </datalist>
              {content.scentTiles.map((tile, index) => {
                const update = (patch: Partial<typeof tile>) =>
                  setContent('scentTiles', replaceItem(content.scentTiles, index, { ...tile, ...patch }));
                return (
                  <div key={index} className="flex flex-wrap items-center gap-2 border-t border-[#141715]/8 pt-3">
                    <input type="text" aria-label={`Box ${index + 1} name`} placeholder="Name" maxLength={30} value={tile.label} onChange={(e) => update({ label: e.target.value })} className={`${INPUT} sm:w-36`} />
                    <input type="text" aria-label={`Box ${index + 1} description`} placeholder="Short description" maxLength={60} value={tile.description} onChange={(e) => update({ description: e.target.value })} className={`${INPUT} flex-1 min-w-[140px]`} />
                    <input type="text" aria-label={`Box ${index + 1} opens`} placeholder="Opens" list="scent-filters" maxLength={40} value={tile.filter} onChange={(e) => update({ filter: e.target.value })} className={`${INPUT} sm:w-36`} />
                    <RowButtons
                      what="box"
                      index={index}
                      count={content.scentTiles.length}
                      onMove={(from, to) => setContent('scentTiles', moveItem(content.scentTiles, from, to))}
                      onRemove={(i) => setContent('scentTiles', removeItem(content.scentTiles, i))}
                    />
                  </div>
                );
              })}
              {content.scentTiles.length < SCENT_TILE_LIMIT && (
                <button type="button" className={SMALL_BUTTON} onClick={() => setContent('scentTiles', [...content.scentTiles, { label: '', description: '', filter: '' }])}>
                  <Plus className="w-3.5 h-3.5" /> Add box
                </button>
              )}
            </Card>

            <Card title="“Why us” points" hint="Three short points. A point with no title and no text is hidden.">
              {textInput('whyTitle', 'Heading', 80, { placeholder: `Why ${shopName}` })}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {([1, 2, 3] as const).map((n) => (
                  <div key={n} className="space-y-2">
                    {basicInput(`whyPoint${n}Title`, `Point ${n} title`, 80)}
                    {basicArea(`whyPoint${n}Body`, `Point ${n} text`, 220, { rows: 4 })}
                  </div>
                ))}
              </div>
            </Card>

            <Card title="Product list">
              {textInput('collectionEyebrow', 'Small heading', 60)}
              {textInput('collectionTitle', 'Heading', 100)}
              {textInput('searchPlaceholder', 'Hint inside the search box', 80)}
              {textInput('emptyShopMessage', 'Message while you have no products', 200)}
              {textInput('noMatchMessage', 'Message when a search finds nothing', 160)}
            </Card>

            <Card title="Layering guide" hint="Appears once you have at least two products in stock that can be layered.">
              {toggle('showLayeringGuide', 'Show this part')}
              {textInput('layeringEyebrow', 'Small heading', 60)}
              {textInput('layeringTitle', 'Heading', 120)}
              {textArea('layeringIntro', 'Introduction', 400, { rows: 3 })}
              {content.layeringOccasions.map((occasion, index) => {
                const update = (patch: Partial<typeof occasion>) =>
                  setContent('layeringOccasions', replaceItem(content.layeringOccasions, index, { ...occasion, ...patch }));
                return (
                  <div key={index} className="border-t border-[#141715]/8 pt-3 grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <Field label={`Occasion ${index + 1} name`}>
                      <input type="text" maxLength={40} value={occasion.label} onChange={(e) => update({ label: e.target.value })} className={INPUT} />
                    </Field>
                    <Field label="Description">
                      <textarea rows={2} maxLength={200} value={occasion.mood} onChange={(e) => update({ mood: e.target.value })} className={INPUT} />
                    </Field>
                    <Field label="Where to apply">
                      <textarea rows={2} maxLength={160} value={occasion.pulsePoints} onChange={(e) => update({ pulsePoints: e.target.value })} className={INPUT} />
                    </Field>
                  </div>
                );
              })}
            </Card>

            <Card title="Gift sets" hint="Products marked as gift sets are listed here.">
              {toggle('showGiftSection', 'Show this part')}
              {textInput('giftEyebrow', 'Small heading', 80)}
              {textInput('giftTitle', 'Heading', 120)}
              {textArea('giftBody', 'Text', 600, { rows: 4, hint: 'Write {shop} where your shop name should appear.' })}
              <ImageField
                label="Gift set picture (optional)"
                hint="A photo of your gift box or bottles."
                value={content.giftImageUrl}
                maxSize={1280}
                onChange={(value) => setContent('giftImageUrl', value)}
                onError={showToast}
              />
            </Card>

            <Card title="Customer reviews" hint="Approve or hide individual reviews in the Community tab.">
              {toggle('showReviews', 'Show this part')}
              {textInput('reviewsTitle', 'Heading', 80)}
              {textInput('reviewsEmptyText', 'Message while there are no reviews', 200)}
            </Card>

            <Card title="Community" hint="Write your announcements and offers in the Community tab.">
              {toggle('showCommunity', 'Show this part')}
              {textInput('communityEyebrow', 'Small heading', 60)}
              {textInput('communityTitle', 'Heading', 120)}
              {textInput('communityButtonText', 'WhatsApp button', 60, { hint: 'Leave empty to hide the button.' })}
              {textArea('communityWhatsappMessage', 'Message the customer starts with', 300)}
              {toggle('showAskForm', 'Show the “ask a question” form')}
              {textInput('askTitle', 'Question form heading', 80)}
              {textInput('askSubtitle', 'Question form hint', 160)}
            </Card>
          </>
        )}

        {section === 'footer' && (
          <>
            <Card title="About your shop" hint="Phone, email, address and hours are in the Settings tab.">
              {basicArea('footerDescription', 'Short description', 400, { placeholder: 'Leave empty to show your tagline and address.' })}
              {basicInput('footerCopyrightText', 'Copyright line', 160, {
                placeholder: `© ${new Date().getFullYear()} ${shopName}. All rights reserved.`,
              })}
              {basicInput('footerBottomText', 'Bottom-right text', 160)}
            </Card>

            <Card title="Footer links" hint={`Your own links, shown under the standard ones. Up to ${FOOTER_LINK_LIMIT}.`}>
              {textInput('footerExploreTitle', 'Heading above the links', 40)}
              <LinkList links={content.footerLinks} limit={FOOTER_LINK_LIMIT} onChange={(links) => setContent('footerLinks', links)} />
            </Card>

            <Card title="Social media" hint="Leave a box empty to hide that icon.">
              {basicInput('instagramUrl', 'Instagram', 300, { placeholder: 'https://instagram.com/…' })}
              {basicInput('facebookUrl', 'Facebook', 300, { placeholder: 'https://facebook.com/…' })}
              {basicInput('youtubeUrl', 'YouTube', 300, { placeholder: 'https://youtube.com/…' })}
            </Card>

            <Card title="Newsletter sign-up">
              {toggle('showNewsletter', 'Show the email sign-up form')}
              {basicInput('footerNewsletterTitle', 'Heading', 80)}
              {basicInput('footerNewsletterSubtitle', 'Text', 200)}
            </Card>

            <Card title="Floating buttons" hint="The buttons in the bottom corner of the shop.">
              {toggle('showHelpChat', 'Show the help chat button')}
              {textInput('helpChatLabel', 'Help chat button words', 30)}
              {textInput('whatsappButtonLabel', 'WhatsApp button words', 30, { hint: 'The button appears when a WhatsApp number is set in Settings.' })}
              {textArea('whatsappMessage', 'Message the customer starts with', 300, { hint: 'Write {shop} where your shop name should appear.' })}
            </Card>
          </>
        )}

        {section === 'guides' && (
          <Card title="Guides (blog)" hint="Articles linked from the footer. Remove them all to hide the link.">
            {textInput('blogTitle', 'Page heading', 80)}
            {textArea('blogIntro', 'Page introduction', 300)}
            {posts.map((post, index) => {
              const update = (patch: Partial<PostDraft>) => setPosts(replaceItem(posts, index, { ...post, ...patch }));
              const open = openPost === index;
              return (
                <div key={index} className="border border-[#141715]/10 rounded-xl p-4 space-y-3">
                  <div className="flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-[#141715] truncate">{post.title || 'New guide'}</div>
                      <div className="text-[11px] text-[#141715]/55">
                        {post.category} · {post.readTime}
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button type="button" className={SMALL_BUTTON} onClick={() => setOpenPost(open ? null : index)}>
                        {open ? 'Close' : 'Edit'}
                      </button>
                      <RowButtons
                        what="guide"
                        index={index}
                        count={posts.length}
                        onMove={(from, to) => {
                          setOpenPost(null);
                          setPosts(moveItem(posts, from, to));
                        }}
                        onRemove={(i) => {
                          setOpenPost(null);
                          setPosts(removeItem(posts, i));
                        }}
                      />
                    </div>
                  </div>
                  {open && (
                    <div className="space-y-3 pt-2 border-t border-[#141715]/8">
                      <Field label="Title">
                        <input type="text" maxLength={120} value={post.title} onChange={(e) => update({ title: e.target.value })} className={INPUT} />
                      </Field>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <Field label="Label">
                          <input type="text" maxLength={40} value={post.category} onChange={(e) => update({ category: e.target.value })} className={INPUT} />
                        </Field>
                        <Field label="Reading time">
                          <input type="text" maxLength={30} value={post.readTime} onChange={(e) => update({ readTime: e.target.value })} className={INPUT} />
                        </Field>
                      </div>
                      <Field label="Short summary">
                        <textarea rows={2} maxLength={300} value={post.description} onChange={(e) => update({ description: e.target.value })} className={INPUT} />
                      </Field>
                      <Field label="Article" hint="Start a heading with ## . Leave an empty line between paragraphs. Start list lines with - .">
                        <textarea rows={14} value={post.body} onChange={(e) => update({ body: e.target.value })} className={INPUT} />
                      </Field>
                    </div>
                  )}
                </div>
              );
            })}
            {posts.length < BLOG_POST_LIMIT && (
              <button
                type="button"
                className={SMALL_BUTTON}
                onClick={() => {
                  setPosts([
                    ...posts,
                    {
                      slug: '',
                      title: '',
                      description: '',
                      category: 'Guide',
                      readTime: '3 min read',
                      publishedDate: new Date().toISOString().slice(0, 10),
                      body: '',
                      isNew: true,
                    },
                  ]);
                  setOpenPost(posts.length);
                }}
              >
                <Plus className="w-3.5 h-3.5" /> Add a guide
              </button>
            )}
          </Card>
        )}

        {section === 'policies' && (
          <>
            <Card title="Policy pages" hint="An empty box means the standard text is shown, which updates itself from your settings. Once you write your own, keep it up to date yourself.">
              {textInput('policyEffectiveDate', 'Effective date shown on every policy', 40)}
            </Card>
            {POLICIES.map((policy) => {
              const key = POLICY_TEXT_KEYS[policy.id];
              return (
                <Card key={policy.id} title={policy.label}>
                  <Field label="Your text" hint="Start a heading with ## . Leave an empty line between paragraphs. Start list lines with - .">
                    <textarea
                      rows={content[key] ? 14 : 2}
                      maxLength={20000}
                      placeholder="The standard text is being shown."
                      value={content[key]}
                      onChange={(e) => setContent(key, e.target.value)}
                      className={INPUT}
                    />
                  </Field>
                  {content[key] ? (
                    <button
                      type="button"
                      className={SMALL_BUTTON}
                      onClick={() => {
                        if (window.confirm(`Throw away your ${policy.label} text and show the standard text again?`)) {
                          setContent(key, '');
                        }
                      }}
                    >
                      Go back to the standard text
                    </button>
                  ) : (
                    <button type="button" className={SMALL_BUTTON} onClick={() => setCopying(policy.id)}>
                      Copy the standard text here so I can change it
                    </button>
                  )}
                </Card>
              );
            })}
          </>
        )}

        {section === 'about' && (
          <Card title="About page (/about)" hint="Your story, shop location and a photo of your counter or bottles.">
            {basicInput('aboutTitle', 'Heading', 120, { placeholder: `About ${shopName}` })}
            {basicInput('aboutLocation', 'Store location', 160, { placeholder: 'Leave empty to use your business address' })}
            {basicArea('aboutBody', 'Your story', 2000, {
              rows: 8,
              hint: 'Leave an empty line between paragraphs.',
              placeholder: 'How your shop started, how you pick oils, and what customers can expect.',
            })}
            <ImageField
              label="About page photo"
              hint="A real photo of your shop works best."
              value={basic.aboutImageUrl}
              maxSize={1280}
              onChange={(value) => setBasic('aboutImageUrl', value)}
              onError={showToast}
            />
          </Card>
        )}

        {section === 'google' && (
          <Card title="Google and link previews" hint="What search results and shared links show for your home page. The preview picture is your banner picture.">
            {textInput('seoTitle', 'Title', 120, { placeholder: `${shopName} — Artisanal Arabic Attars & Pure Perfume Oils` })}
            {textArea('seoDescription', 'Description', 200, { rows: 3, hint: 'Leave empty to use the text under your headline.' })}
          </Card>
        )}
      </fieldset>

      {copying && (
        <div ref={copyRef} hidden>
          <PolicyBody
            policy={copying}
            settings={settings}
            content={{ ...content, policyRefundText: '', policyShippingText: '', policyPrivacyText: '', policyTermsText: '' }}
          />
        </div>
      )}

      <div className="fixed bottom-0 inset-x-0 lg:left-64 z-40 bg-white border-t border-[#141715]/10 px-3 sm:px-4 py-3 flex items-center justify-end gap-2 sm:gap-3">
        <span className={`text-xs font-semibold mr-auto min-w-0 truncate ${dirty ? 'text-[#92400E]' : 'text-[#141715]/50'}`}>
          {dirty ? 'Changes not saved yet' : 'All changes saved'}
        </span>
        <button
          type="button"
          className={SMALL_BUTTON}
          disabled={!dirty || saving}
          onClick={() => {
            setDraft(draftFrom(settings));
            setOpenPost(null);
            markDirty(false);
          }}
        >
          Undo
        </button>
        <button
          type="button"
          disabled={!dirty || saving}
          onClick={save}
          className="px-4 sm:px-5 py-2.5 text-xs font-semibold whitespace-nowrap shrink-0 bg-[#0B3B2B] text-white rounded-lg hover:bg-[#092A20] cursor-pointer disabled:opacity-40 disabled:cursor-default"
        >
          {saving ? 'Saving…' : 'Save changes'}
        </button>
      </div>
    </div>
  );
}
