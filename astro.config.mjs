// @ts-check
import { defineConfig, passthroughImageService } from 'astro/config';

// SITE_URL di-set saat deploy (mis. https://mantuba.com). Dipakai untuk canonical & sitemap.
export default defineConfig({
  site: process.env.SITE_URL || 'https://mantuba.com',
  trailingSlash: 'ignore',
  // ASTRO_OUT_DIR dipakai server admin: build ke folder sementara lalu ditukar atomik.
  outDir: process.env.ASTRO_OUT_DIR || './dist',
  build: { format: 'directory' },
  image: { service: passthroughImageService() },
  prefetch: { prefetchAll: false, defaultStrategy: 'hover' },
});
