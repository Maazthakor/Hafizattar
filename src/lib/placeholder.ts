// Shown wherever a product has no photo yet: a plain line drawing of an attar bottle.
const BOTTLE =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 90">' +
  '<rect width="120" height="90" fill="#0B3B2B"/>' +
  '<g fill="none" stroke="#D4AF63" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' +
  '<circle cx="60" cy="20" r="6"/><path d="M60 26v6M53 32h14v9H53z"/>' +
  '<path d="M55 41c-11 4-17 12-17 21 0 7 4 12 9 12h26c5 0 9-5 9-12 0-9-6-17-17-21"/>' +
  '<path d="M44 60h32"/></g></svg>';

export const PRODUCT_PLACEHOLDER = `data:image/svg+xml,${encodeURIComponent(BOTTLE)}`;
