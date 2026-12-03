export const siteConfig = {
  name: 'ДАРО — Каталог метричних книг',
  shortName: 'Метричні книги ДАРО',
  description:
    'Інтерактивна мапа та каталог оцифрованих метричних книг Державного архіву Рівненської області (ДАРО) для генеалогічних та історичних досліджень.',
  keywords: [
    'метричні книги',
    'ДАРО',
    'Державний архів Рівненської області',
    'архів',
    'генеалогія',
    'Рівненська область',
    'парафії Волині',
    'історія України',
  ],
  locale: 'uk_UA',
  lang: 'uk',
  ogImagePath: '/og-image.png',
  githubUrl: 'https://github.com/bnotezz/parafii_map',
  verification: {
    google: 'nMBwT6ko1JZKKKwSmhRhiVVzMzXjgtnLhPAq9rL_xq8',
    bing: 'EB35443237760ADFC57F7289BBD70E79',
  },
} as const;

export function resolveSiteUrl(astroSite?: URL): string {
  if (astroSite) {
    return astroSite.toString().replace(/\/$/, '');
  }
  const envUrl =
    import.meta.env.SITE ||
    (typeof process !== 'undefined' ? process.env.SITE_URL : undefined) ||
    'https://daro-metric-map.pages.dev';
  const normalized = envUrl.startsWith('http') ? envUrl : `https://${envUrl}`;
  return normalized.replace(/\/$/, '');
}
