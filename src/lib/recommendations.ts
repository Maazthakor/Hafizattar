// "Pairs well with" suggestions for a product page. Pure functions, so they can be tested without the page.
// Order of preference: products that can be bought now, then the closest match by family, category and notes.

/** The product fields the ranking uses. */
export interface PairingCandidate {
  id: number;
  name: string;
  categoryId: number | null;
  fragranceFamily: string;
  topNotes: string;
  middleNotes: string;
  baseNotes: string;
  isBestSeller: boolean;
  isActive: boolean;
  variants: Array<{ stockQuantity: number }>;
}

/** Splits note text such as "Rose, Oud; Saffron" into lower-case notes. Empty parts are dropped. */
export function noteTokens(...texts: string[]): Set<string> {
  const tokens = new Set<string>();
  for (const text of texts) {
    for (const part of text.split(/[,;/|·•]+/)) {
      const token = part.trim().toLowerCase();
      if (token) tokens.add(token);
    }
  }
  return tokens;
}

export function hasStockNow(product: Pick<PairingCandidate, 'variants'>): boolean {
  return product.variants.some((variant) => variant.stockQuantity > 0);
}

/** How closely a candidate matches the product being viewed. Higher is closer. The largest score is 8. */
export function scorePairing(
  base: Pick<PairingCandidate, 'categoryId' | 'fragranceFamily' | 'topNotes' | 'middleNotes' | 'baseNotes'>,
  candidate: Pick<PairingCandidate, 'categoryId' | 'fragranceFamily' | 'topNotes' | 'middleNotes' | 'baseNotes' | 'isBestSeller'>,
): number {
  let score = 0;
  if (base.categoryId !== null && candidate.categoryId === base.categoryId) score += 2;
  const family = base.fragranceFamily.trim().toLowerCase();
  if (family && candidate.fragranceFamily.trim().toLowerCase() === family) score += 2;
  const baseNotes = noteTokens(base.topNotes, base.middleNotes, base.baseNotes);
  const candidateNotes = noteTokens(candidate.topNotes, candidate.middleNotes, candidate.baseNotes);
  let shared = 0;
  for (const note of candidateNotes) {
    if (baseNotes.has(note)) shared += 1;
  }
  score += Math.min(shared, 3);
  if (candidate.isBestSeller) score += 1;
  return score;
}

/**
 * The products to suggest beside this one: at most `limit`, never the product itself, never a switched-off
 * product. Products with a size in stock come first, then the closest matches. Ties go by name, so the
 * same page always shows the same suggestions.
 */
export function pickPairings<T extends PairingCandidate>(
  base: Pick<PairingCandidate, 'id' | 'categoryId' | 'fragranceFamily' | 'topNotes' | 'middleNotes' | 'baseNotes'>,
  candidates: T[],
  limit = 4,
): T[] {
  return candidates
    .filter((candidate) => candidate.id !== base.id && candidate.isActive)
    .map((candidate) => ({
      candidate,
      inStock: hasStockNow(candidate),
      score: scorePairing(base, candidate),
    }))
    .sort(
      (a, b) =>
        Number(b.inStock) - Number(a.inStock) ||
        b.score - a.score ||
        a.candidate.name.localeCompare(b.candidate.name),
    )
    .slice(0, Math.max(0, limit))
    .map((entry) => entry.candidate);
}
