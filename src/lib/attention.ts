// "Needs your attention" for the admin overview. The counts come from data the admin already has, so
// this module only decides what to show and how to word it. It is pure, so it can be tested directly.

/** Things the owner can act on today. Each count is a number of items, not a list. */
export interface AttentionCounts {
  /** Orders still waiting to be accepted. */
  pendingOrders: number;
  /** Orders flagged as possible duplicates (same phone and amount, close together). */
  possibleDuplicates: number;
  /** Customer enquiries that have not been read yet (status "new"). */
  newEnquiries: number;
  /** Back-in-stock requests whose size is in stock now and whose customer has not been told. */
  readyBackInStock: number;
  /** Sizes with 5 or fewer left. */
  lowStock: number;
}

export type AttentionKey = keyof AttentionCounts;

export interface AttentionItem {
  key: AttentionKey;
  count: number;
  /** Plain words for the button, for example "2 orders waiting to be accepted". */
  text: string;
}

/** The order the items are shown in. */
const ATTENTION_ORDER: readonly AttentionKey[] = [
  'pendingOrders',
  'possibleDuplicates',
  'newEnquiries',
  'readyBackInStock',
  'lowStock',
];

/** [one item, several items] for each kind of thing that needs attention. */
const ATTENTION_WORDS: Record<AttentionKey, [string, string]> = {
  pendingOrders: ['order waiting to be accepted', 'orders waiting to be accepted'],
  possibleDuplicates: ['possible duplicate order to check', 'possible duplicate orders to check'],
  newEnquiries: ['new customer enquiry to read', 'new customer enquiries to read'],
  readyBackInStock: ['back-in-stock request ready to send', 'back-in-stock requests ready to send'],
  lowStock: ['size running low', 'sizes running low'],
};

/** A whole, non-negative count. Anything else (missing, negative, NaN) counts as nothing. */
function wholeCount(value: number | undefined): number {
  if (value === undefined || !Number.isFinite(value) || value <= 0) return 0;
  return Math.floor(value);
}

/**
 * The things that need attention, in a fixed order. Anything with nothing to do is left out, and so is a
 * count that has not loaded yet (undefined), so a slow request never shows a false zero.
 */
export function attentionItems(counts: Partial<AttentionCounts>): AttentionItem[] {
  const items: AttentionItem[] = [];
  for (const key of ATTENTION_ORDER) {
    const count = wholeCount(counts[key]);
    if (count === 0) continue;
    const [one, many] = ATTENTION_WORDS[key];
    items.push({ key, count, text: `${count} ${count === 1 ? one : many}` });
  }
  return items;
}
