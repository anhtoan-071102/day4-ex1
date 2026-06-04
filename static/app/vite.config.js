import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

/**
 * Vite configuration for the Forge Custom UI issue panel.
 *
 * Key settings explained:
 *
 * base: './'
 *   CRITICAL for Forge. When Forge serves the built files from its CDN,
 *   the assets (JS, CSS) must use relative paths (./assets/...) rather
 *   than absolute paths (/assets/...). Without this, the browser tries
 *   to load assets from the page's root domain instead of from Forge's
 *   CDN, causing a blank panel with 404 errors.
 *
 * build.outDir: 'build'
 *   Matches the path configured in manifest.yml under resources[].path.
 *   Forge reads the compiled files from this directory when deploying.
 */
export default defineConfig({
  plugins: [react()],
  base: './',
  build: {
    outDir: 'build',
  },
});