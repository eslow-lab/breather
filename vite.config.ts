import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import {defineConfig, type Plugin} from 'vite';
import {execSync} from 'node:child_process';

/** Shown in Ajustes. Set BREATHER_VERSION when building a zip for the server (e.g. v0_5). */
const APP_VERSION = process.env.BREATHER_VERSION || 'dev';
let APP_COMMIT = 'local';
try {
  APP_COMMIT = execSync('git rev-parse --short HEAD').toString().trim();
} catch {
  // not a git checkout
}

/**
 * Content-Security-Policy for the published build only (the dev server needs an
 * inline script for React refresh). Everything — scripts, styles, fonts — comes
 * from the app's own folder; nothing is loaded from other servers.
 */
const CSP = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "font-src 'self' data:",
  "img-src 'self' data:",
  "connect-src 'self'",
  "media-src 'self' data: blob:",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'none'",
].join('; ');

function contentSecurityPolicy(): Plugin {
  return {
    name: 'breather-csp',
    apply: 'build',
    transformIndexHtml: () => [
      { tag: 'meta', attrs: { 'http-equiv': 'Content-Security-Policy', content: CSP }, injectTo: 'head-prepend' },
    ],
  };
}

export default defineConfig(() => {
  return {
    plugins: [react(), tailwindcss(), contentSecurityPolicy()],
    define: {
      __APP_VERSION__: JSON.stringify(APP_VERSION),
      __APP_COMMIT__: JSON.stringify(APP_COMMIT),
    },
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modifyâfile watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
