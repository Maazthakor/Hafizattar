import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildDefaultOgImageUrl,
  buildProductOgImageUrl,
  buildSitemapXml,
  escapeXml,
  getImageDimensions,
  parseDataImageUri,
  resolveLocalImageFilename,
  resolveSiteOrigin,
} from '../src/lib/seo';

test('escapeXml escapes special XML characters safely', () => {
  assert.equal(escapeXml(`Oud & "Rose" <6ml> 'Pure'`), 'Oud &amp; &quot;Rose&quot; &lt;6ml&gt; &apos;Pure&apos;');
});

test('resolveSiteOrigin prefers APP_URL and rejects unsafe schemes', () => {
  assert.equal(resolveSiteOrigin('http://localhost:3000', 'https://alhafizperfume.in/'), 'https://alhafizperfume.in');
  assert.equal(resolveSiteOrigin('https://demo.example.com/', ''), 'https://demo.example.com');
  assert.equal(resolveSiteOrigin('javascript:alert(1)', ''), '');
});

test('parseDataImageUri decodes valid raster images and rejects SVG', () => {
  // Minimal 1x1 PNG
  const pngBase64 =
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
  const parsed = parseDataImageUri(`data:image/png;base64,${pngBase64}`);
  assert.ok(parsed);
  assert.equal(parsed.mimeType, 'image/png');
  assert.deepEqual(getImageDimensions(parsed.buffer, 'image/png'), { width: 1, height: 1 });

  const svgRejected = parseDataImageUri(`data:image/svg+xml;base64,${Buffer.from('<svg/>').toString('base64')}`);
  assert.equal(svgRejected, null);
});

test('resolveLocalImageFilename blocks path traversal and non-images', () => {
  assert.deepEqual(resolveLocalImageFilename('/src/assets/images/attar_royal_oud_1796980164801.webp?v=1'), {
    filename: 'attar_royal_oud_1796980164801.webp',
    mimeType: 'image/webp',
  });
  assert.equal(resolveLocalImageFilename('/src/assets/images/../../etc/passwd'), null);
  assert.equal(resolveLocalImageFilename('/src/assets/images/nested/file.webp'), null);
  assert.equal(resolveLocalImageFilename('/src/assets/images/script.js'), null);
});

test('getImageDimensions reads WebP canvas dimensions', () => {
  // Extended (VP8X) header: canvas width and height are stored minus one, 24-bit little-endian.
  const header = Buffer.alloc(30);
  header.write('RIFF', 0, 'ascii');
  header.writeUInt32LE(22, 4);
  header.write('WEBPVP8X', 8, 'ascii');
  header.writeUInt32LE(10, 16);
  header.writeUIntLE(960 - 1, 24, 3);
  header.writeUIntLE(717 - 1, 27, 3);
  assert.deepEqual(getImageDimensions(header, 'image/webp'), { width: 960, height: 717 });
});

test('buildSitemapXml outputs image sitemap entries for homepage, about, blog, and active products', () => {
  const xml = buildSitemapXml({
    base: 'https://alhafizperfume.in',
    shopName: 'Al-Hafiz Perfume',
    contentPaths: ['/about', '/blog', '/blog/oud-vs-musk'],
    products: [
      {
        slug: 'al-shams-royal-oud',
        name: 'Al-Shams Royal & Oud',
        updatedAt: '2026-12-15T10:00:00.000Z',
        imageUrls: ['https://cdn.example.com/oud-extra.webp', 'data:image/png;base64,AAAA'],
      },
    ],
  });

  assert.ok(xml.includes('xmlns:image="http://www.google.com/schemas/sitemap-image/1.1"'));
  assert.ok(xml.includes(`<image:loc>${buildDefaultOgImageUrl('https://alhafizperfume.in')}</image:loc>`));
  assert.ok(xml.includes('<loc>https://alhafizperfume.in/about</loc>'));
  assert.ok(xml.includes('<loc>https://alhafizperfume.in/blog</loc>'));
  assert.ok(xml.includes('<loc>https://alhafizperfume.in/blog/oud-vs-musk</loc>'));
  assert.ok(xml.includes('<loc>https://alhafizperfume.in/product/al-shams-royal-oud</loc>'));
  assert.ok(xml.includes('<lastmod>2026-12-15</lastmod>'));
  assert.ok(xml.includes('<changefreq>weekly</changefreq>'));
  assert.ok(xml.includes(`<image:loc>${buildProductOgImageUrl('https://alhafizperfume.in', 'al-shams-royal-oud')}</image:loc>`));
  assert.ok(xml.includes('<image:loc>https://cdn.example.com/oud-extra.webp</image:loc>'));
  assert.ok(xml.includes('<image:title>Al-Shams Royal &amp; Oud</image:title>'));
  assert.ok(!xml.includes('data:image/png'));
});
