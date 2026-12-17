// @ts-check
import { defineConfig } from 'astro/config';

// SITE_URL is set in CI / the host's environment once the domain is confirmed.
const site = process.env.SITE_URL || 'https://tgs.example.in';

export default defineConfig({
  site,
  output: 'static',
  trailingSlash: 'ignore',
  build: {
    format: 'directory',
    inlineStylesheets: 'auto',
  },
  prefetch: {
    prefetchAll: false,
    defaultStrategy: 'hover',
  },
  compressHTML: true,
});
