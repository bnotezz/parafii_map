import { defineConfig, fontProviders } from 'astro/config';
import react from '@astrojs/react';
import sitemap from '@astrojs/sitemap';
import tailwindcss from '@tailwindcss/vite';

const rawSite =
  process.env.SITE_URL ||
  process.env.CF_PAGES_URL ||
  'https://daro-metric-map.pages.dev';
const site = rawSite.startsWith('http') ? rawSite : `https://${rawSite}`;

export default defineConfig({
  site,
  output: 'static',
  trailingSlash: 'always',
  build: {
    format: 'directory',
  },
  prefetch: {
    prefetchAll: true,
    defaultStrategy: 'hover',
  },
  integrations: [
    react(),
    sitemap({
      filter: (page) => !page.includes('/search/') && !page.includes('/404'),
    }),
  ],
  fonts: [
    {
      provider: fontProviders.fontsource(),
      name: 'Inter',
      cssVariable: '--font-inter',
      weights: ['400 700'],
      styles: ['normal'],
      subsets: ['latin', 'cyrillic'],
    },
    {
      provider: fontProviders.fontsource(),
      name: 'Literata',
      cssVariable: '--font-literata',
      weights: ['500 700'],
      styles: ['normal'],
      subsets: ['latin', 'cyrillic'],
    },
    {
      provider: fontProviders.fontsource(),
      name: 'JetBrains Mono',
      cssVariable: '--font-jetbrains-mono',
      weights: [400, 500],
      styles: ['normal'],
      subsets: ['latin', 'cyrillic'],
    },
  ],
  vite: {
    plugins: [tailwindcss()],
  },
});
