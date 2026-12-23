import path from 'path';

export interface SitemapProductInput {
  slug: string;
  name: string;
  updatedAt?: Date | string | null;
  imageUrls?: string[];
}

export interface ImageDimensions {
  width: number;
  height: number;
}

const ALLOWED_RASTER_MIMES = new Set([
  'image/png',
  'image/jpeg',
  'image/webp',
  'image/gif',
]);

const EXT_TO_MIME: Record<string, string> = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
};

export function escapeHtmlAttr(str: string): string {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

export function escapeXml(str: string): string {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export function serializeJsonLd(obj: unknown): string {
  return JSON.stringify(obj).replace(/</g, '\\u003c');
}

export function resolveSiteOrigin(reqOrigin: string, envAppUrl?: string): string {
  const candidate = (envAppUrl || reqOrigin || '').trim();
  if (!candidate) return '';
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return '';
    return candidate.replace(/\/+$/, '');
  } catch {
    return '';
  }
}

export function buildProductOgImageUrl(base: string, slug: string): string {
  const cleanBase = base.replace(/\/+$/, '');
  return `${cleanBase}/api/og/product/${encodeURIComponent(slug)}`;
}

export function buildDefaultOgImageUrl(base: string): string {
  const cleanBase = base.replace(/\/+$/, '');
  return `${cleanBase}/api/og/default`;
}

export function parseDataImageUri(
  uri: string,
  maxBytes = 10 * 1024 * 1024,
): { mimeType: string; buffer: Buffer } | null {
  if (!uri || !uri.startsWith('data:')) return null;
  const match = uri.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,([A-Za-z0-9+/=\s]+)$/);
  if (!match) return null;
  let mimeType = match[1].toLowerCase();
  if (mimeType === 'image/jpg') mimeType = 'image/jpeg';
  // Explicitly reject SVG to avoid active content rendering on direct navigation.
  if (!ALLOWED_RASTER_MIMES.has(mimeType)) return null;

  const cleanBase64 = match[2].replace(/\s+/g, '');
  const estimatedBytes = Math.floor((cleanBase64.length * 3) / 4);
  if (estimatedBytes <= 0 || estimatedBytes > maxBytes) return null;

  const buffer = Buffer.from(cleanBase64, 'base64');
  if (buffer.length === 0 || buffer.length > maxBytes) return null;
  return { mimeType, buffer };
}

export function resolveLocalImageFilename(rawUrl: string): { filename: string; mimeType: string } | null {
  if (!rawUrl || typeof rawUrl !== 'string') return null;
  const clean = rawUrl.split('?')[0].split('#')[0].trim();
  const prefix = '/src/assets/images/';
  if (!clean.startsWith(prefix)) return null;

  const relative = clean.slice(prefix.length);
  // Reject nested paths or traversal attempts.
  if (!relative || relative.includes('/') || relative.includes('\\') || relative.includes('..')) {
    return null;
  }
  const filename = path.basename(relative);
  const ext = path.extname(filename).toLowerCase();
  const mimeType = EXT_TO_MIME[ext];
  if (!mimeType) return null;
  return { filename, mimeType };
}

export function isSafeHttpUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function getImageDimensions(buffer: Buffer, mimeType: string): ImageDimensions | null {
  if (!buffer || buffer.length < 16) return null;

  // PNG: 8-byte signature + IHDR chunk (width at 16, height at 20, big-endian uint32)
  if (mimeType === 'image/png' && buffer.length >= 24) {
    const isPng =
      buffer[0] === 0x89 &&
      buffer[1] === 0x50 &&
      buffer[2] === 0x4e &&
      buffer[3] === 0x47;
    if (isPng) {
      const width = buffer.readUInt32BE(16);
      const height = buffer.readUInt32BE(20);
      if (width > 0 && height > 0) return { width, height };
    }
    return null;
  }

  // GIF: "GIF87a" / "GIF89a" (width at 6, height at 8, little-endian uint16)
  if (mimeType === 'image/gif' && buffer.length >= 10) {
    const sig = buffer.toString('ascii', 0, 6);
    if (sig === 'GIF87a' || sig === 'GIF89a') {
      const width = buffer.readUInt16LE(6);
      const height = buffer.readUInt16LE(8);
      if (width > 0 && height > 0) return { width, height };
    }
    return null;
  }

  // WebP: RIFF....WEBP + VP8X / VP8L / VP8
  if (mimeType === 'image/webp' && buffer.length >= 30) {
    if (buffer.toString('ascii', 0, 4) !== 'RIFF' || buffer.toString('ascii', 8, 12) !== 'WEBP') {
      return null;
    }
    const chunkType = buffer.toString('ascii', 12, 16);
    if (chunkType === 'VP8X' && buffer.length >= 30) {
      const width = 1 + buffer.readUIntLE(24, 3);
      const height = 1 + buffer.readUIntLE(27, 3);
      if (width > 0 && height > 0) return { width, height };
    } else if (chunkType === 'VP8L' && buffer.length >= 25) {
      const b0 = buffer[21];
      const b1 = buffer[22];
      const b2 = buffer[23];
      const b3 = buffer[24];
      const width = 1 + (((b1 & 0x3f) << 8) | b0);
      const height = 1 + (((b3 & 0x0f) << 10) | (b2 << 2) | ((b1 & 0xc0) >> 6));
      if (width > 0 && height > 0) return { width, height };
    } else if (chunkType === 'VP8 ' && buffer.length >= 30) {
      // Lossy VP8 bitstream frame header starts at offset 20, signature 9D 01 2A at 23..25
      if (buffer[23] === 0x9d && buffer[24] === 0x01 && buffer[25] === 0x2a) {
        const width = buffer.readUInt16LE(26) & 0x3fff;
        const height = buffer.readUInt16LE(28) & 0x3fff;
        if (width > 0 && height > 0) return { width, height };
      }
    }
    return null;
  }

  // JPEG: scan markers for SOF0..SOF3 (0xC0..0xC3)
  if (mimeType === 'image/jpeg' && buffer[0] === 0xff && buffer[1] === 0xd8) {
    let offset = 2;
    while (offset + 9 < buffer.length) {
      if (buffer[offset] !== 0xff) {
        offset++;
        continue;
      }
      const marker = buffer[offset + 1];
      if (marker === 0xd8 || marker === 0xd9) {
        offset += 2;
        continue;
      }
      if (marker >= 0xc0 && marker <= 0xc3) {
        const height = buffer.readUInt16BE(offset + 5);
        const width = buffer.readUInt16BE(offset + 7);
        if (width > 0 && height > 0) return { width, height };
        return null;
      }
      const segLength = buffer.readUInt16BE(offset + 2);
      if (segLength < 2) return null;
      offset += 2 + segLength;
    }
  }

  return null;
}

export function buildSitemapXml(params: {
  base: string;
  products: SitemapProductInput[];
  policyPaths?: string[];
  contentPaths?: string[];
  shopName?: string;
  includeDefaultImage?: boolean;
}): string {
  const cleanBase = params.base.replace(/\/+$/, '');
  const safeBase = escapeXml(cleanBase);
  const policyPaths = params.policyPaths ?? ['/privacy', '/refund', '/shipping', '/terms'];
  const contentPaths = params.contentPaths ?? ['/about', '/blog'];
  const shopName = params.shopName || 'Al-Hafiz Perfume';

  const entries: string[] = [];

  // Homepage
  const homeImage =
    params.includeDefaultImage === false
      ? ''
      : `<image:image><image:loc>${escapeXml(buildDefaultOgImageUrl(cleanBase))}</image:loc><image:title>${escapeXml(shopName)}</image:title></image:image>`;
  entries.push(
    `<url>` +
      `<loc>${safeBase}/</loc>` +
      `<changefreq>daily</changefreq>` +
      `<priority>1.0</priority>` +
      homeImage +
    `</url>`,
  );

  // About & Blog pages
  for (const c of contentPaths) {
    entries.push(
      `<url>` +
        `<loc>${safeBase}${escapeXml(c)}</loc>` +
        `<changefreq>monthly</changefreq>` +
        `<priority>${c === '/about' ? '0.6' : '0.7'}</priority>` +
      `</url>`,
    );
  }

  // Policy pages
  for (const p of policyPaths) {
    entries.push(
      `<url>` +
        `<loc>${safeBase}${escapeXml(p)}</loc>` +
        `<changefreq>monthly</changefreq>` +
        `<priority>0.3</priority>` +
      `</url>`,
    );
  }

  // Active product detail pages with image sitemap entries
  for (const prod of params.products) {
    if (!prod.slug) continue;
    const loc = escapeXml(`${cleanBase}/product/${encodeURIComponent(prod.slug)}`);
    const lastmodDate = prod.updatedAt ? new Date(prod.updatedAt) : null;
    const lastmod =
      lastmodDate && !Number.isNaN(lastmodDate.getTime())
        ? `<lastmod>${lastmodDate.toISOString().split('T')[0]}</lastmod>`
        : '';

    const imageLocs = new Set<string>();
    // Always include the dedicated OG image URL for the product detail page
    imageLocs.add(buildProductOgImageUrl(cleanBase, prod.slug));

    for (const rawUrl of prod.imageUrls ?? []) {
      if (!rawUrl || rawUrl.startsWith('data:')) continue;
      if (isSafeHttpUrl(rawUrl)) {
        imageLocs.add(rawUrl);
      }
    }

    const imagesXml = Array.from(imageLocs)
      .slice(0, 5)
      .map(
        (imgUrl) =>
          `<image:image>` +
            `<image:loc>${escapeXml(imgUrl)}</image:loc>` +
            `<image:title>${escapeXml(prod.name)}</image:title>` +
          `</image:image>`,
      )
      .join('');

    entries.push(
      `<url>` +
        `<loc>${loc}</loc>` +
        lastmod +
        `<changefreq>weekly</changefreq>` +
        `<priority>0.8</priority>` +
        imagesXml +
      `</url>`,
    );
  }

  return (
    `<?xml version="1.0" encoding="UTF-8"?>` +
    `<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" ` +
    `xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">` +
    entries.join('') +
    `</urlset>`
  );
}
