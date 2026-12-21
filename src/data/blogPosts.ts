export interface BlogPost {
  slug: string;
  title: string;
  description: string;
  category: string;
  readTime: string;
  publishedDate: string;
  sections: Array<{
    heading: string;
    paragraphs: string[];
  }>;
}

export const BLOG_POSTS: BlogPost[] = [
  {
    slug: 'how-to-wear-attar',
    title: 'How to Wear Attar',
    description:
      'A simple guide to applying alcohol-free attar oils on pulse points and clothing so a few drops go a long way.',
    category: 'Guide',
    readTime: '3 min read',
    publishedDate: '2026-01-15',
    sections: [
      {
        heading: 'Start with a small amount',
        paragraphs: [
          'Unlike alcohol-based sprays, pure attars are concentrated perfume oils. One or two light swipes from the glass dipstick or roll-on are usually enough for daily wear.',
          'Applying too much at once can make a fragrance feel heavy, especially in warm Indian weather. Start light and add another touch later only if you want more projection.',
        ],
      },
      {
        heading: 'Focus on warm pulse points',
        paragraphs: [
          'Dab gently on your inner wrists, behind the ears, the base of the throat, or the inside of the elbows. Body warmth slowly opens the oil from the top notes into the heart and base.',
          'Avoid rubbing your wrists together after applying. Friction warms the oil too quickly and can flatten delicate top notes like saffron, citrus, or rose.',
        ],
      },
      {
        heading: 'Using attar on clothes',
        paragraphs: [
          'Many attar wearers prefer placing a tiny smear on clean cotton cuffs, collars, or a scarf. Natural fabrics hold oil scents well through the day.',
          'Always test dark or resinous oils (such as aged oud or amber) on an inside seam first, since deep-colored botanical extracts can mark pale or delicate silks.',
        ],
      },
    ],
  },
  {
    slug: 'oud-vs-musk',
    title: 'Oud vs Musk',
    description:
      'Understand the difference in scent profile, warmth, and best occasions between woody oud attars and clean musk oils.',
    category: 'Scent Notes',
    readTime: '4 min read',
    publishedDate: '2026-02-02',
    sections: [
      {
        heading: 'What oud smells like',
        paragraphs: [
          'Oud (agarwood) is rich, woody, resinous, and often slightly smoky or earthy. It gives an unmistakable presence that lingers close to the skin and fabric.',
          'Oud oils shine during cooler evenings, weddings, festive gatherings, and moments when you want a deep, traditional signature scent.',
        ],
      },
      {
        heading: 'What musk smells like',
        paragraphs: [
          'Musk attars are generally softer, smoother, and skin-like. White musk leans clean, airy, and gently soapy, while darker musks feel warmer and slightly powdery.',
          'Because musk blends easily with your natural scent, it works effortlessly for office wear, daytime errands, prayer, and hot summer afternoons.',
        ],
      },
      {
        heading: 'Which should you try first?',
        paragraphs: [
          'If you enjoy fresh, approachable oils that people notice only when standing close, begin with a white musk or floral musk in a 3 ml vial.',
          'If you prefer bold warmth with depth and woodiness, try an oud blend paired with rose or saffron. You can also layer a drop of musk first and a touch of oud on top to soften its edge.',
        ],
      },
    ],
  },
  {
    slug: 'how-to-make-attar-last-longer',
    title: 'How to Make Attar Last Longer',
    description:
      'Practical storage and application habits that keep your alcohol-free attar oils smelling steady from morning to evening.',
    category: 'Care',
    readTime: '3 min read',
    publishedDate: '2026-02-18',
    sections: [
      {
        heading: 'Apply on moisturised skin',
        paragraphs: [
          'Dry skin absorbs oil quickly, causing the fragrance to fade sooner. Applying attar right after a shower—or over a thin layer of unscented lotion—helps the oil sit on the skin and release slowly.',
        ],
      },
      {
        heading: 'Layer lightly with matching notes',
        paragraphs: [
          'Pairing an unscented body oil with a touch of attar on both skin and the inner edge of cotton clothing creates a steady scent bubble without overwhelming a room.',
        ],
      },
      {
        heading: 'Store bottles away from heat and sunlight',
        paragraphs: [
          'Direct sun, humid bathrooms, and hot car dashboards break down natural aromatic compounds over time. Keep caps tightened firmly and store flacons upright in a cool, dark drawer or box.',
          'Keeping the glass stick clean also prevents skin oils or dust from mixing back into the bottle, preserving the clarity of the aroma across months of use.',
        ],
      },
    ],
  },
];

export function getBlogPostBySlug(slug: string): BlogPost | undefined {
  return BLOG_POSTS.find((post) => post.slug === slug);
}
