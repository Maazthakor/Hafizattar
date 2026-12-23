import test from 'node:test';
import assert from 'node:assert/strict';
import {
  compactSiteContent,
  isAcceptedImage,
  isSafeLinkUrl,
  resolveSiteContent,
  sanitizeSiteContent,
  sectionsToText,
  textToSections,
  uniqueSlug,
} from '../src/lib/siteContent.ts';
import { BLOG_POSTS } from '../src/data/blogPosts.ts';

test('nothing saved means every default, and nothing to store', () => {
  const content = resolveSiteContent({});
  assert.equal(content.bestSellersTitle, 'Best Sellers');
  assert.equal(content.heroImageUrl, '');
  assert.deepEqual(content.blogPosts, BLOG_POSTS);
  assert.deepEqual(compactSiteContent(content), {});
});

test('only changed fields are stored, including deliberately emptied ones', () => {
  const content = resolveSiteContent({});
  content.scentTitle = 'Pick a scent';
  content.communityButtonText = '';
  content.showReviews = false;
  assert.deepEqual(compactSiteContent(content), {
    scentTitle: 'Pick a scent',
    communityButtonText: '',
    showReviews: false,
  });
  const reloaded = resolveSiteContent(compactSiteContent(content));
  assert.equal(reloaded.communityButtonText, '');
  assert.equal(reloaded.showReviews, false);
});

test('the default guides survive a trip through the editor text box unchanged', () => {
  for (const post of BLOG_POSTS) {
    assert.deepEqual(textToSections(sectionsToText(post.sections)), post.sections);
  }
});

test('textToSections reads headings, paragraphs and list lines', () => {
  assert.deepEqual(textToSections('Intro line\r\n\r\n## One\r\nA\r\n\r\n- x\r\n- y\r\n## Two'), [
    { heading: '', paragraphs: ['Intro line'] },
    { heading: 'One', paragraphs: ['A', '- x\n- y'] },
    { heading: 'Two', paragraphs: [] },
  ]);
});

test('only safe link addresses are accepted', () => {
  for (const url of ['https://instagram.com/x', '/about', '#gift-sets', 'mailto:a@b.co', 'tel:+911234567890']) {
    assert.equal(isSafeLinkUrl(url), true, url);
  }
  for (const url of ['javascript:alert(1)', 'data:text/html,x', '//evil.example', '/\\evil.example', 'instagram.com/x']) {
    assert.equal(isSafeLinkUrl(url), false, url);
  }
});

test('only real picture data and addresses are accepted as images', () => {
  assert.equal(isAcceptedImage('data:image/jpeg;base64,AAAA'), true);
  assert.equal(isAcceptedImage('https://cdn.example.com/a.jpg'), true);
  assert.equal(isAcceptedImage('/api/site-media/hero?v=0a1b2c3d4e5f'), true);
  assert.equal(isAcceptedImage('data:image/svg+xml;base64,AAAA'), false);
  assert.equal(isAcceptedImage('data:text/html;base64,AAAA'), false);
  assert.equal(isAcceptedImage('/assets/../.env'), false);
});

test('sanitizeSiteContent names the fields it refuses and drops unknown ones', () => {
  const { content, rejected } = sanitizeSiteContent({
    footerLinks: [{ label: 'Bad', url: 'javascript:alert(1)' }],
    heroImageUrl: 'data:text/html;base64,AAAA',
    scentTitle: '  Scents  ',
    somethingElse: true,
  });
  assert.deepEqual(rejected.sort(), ['Footer links', 'Top banner photo']);
  assert.deepEqual(content, { scentTitle: 'Scents' });
});

test('guide web addresses stay unique', () => {
  assert.equal(uniqueSlug('How to wear attar!', ['how-to-wear-attar']), 'how-to-wear-attar-2');
  assert.equal(uniqueSlug('अत्तर', []), 'guide');
});
