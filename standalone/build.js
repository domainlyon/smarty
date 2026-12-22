// Builds the single-file version into docs/index.html (also usable with GitHub Pages).
import { build } from 'esbuild'; import { readFileSync as r, writeFileSync } from 'node:fs';
const out = await build({ entryPoints: ['standalone/main.js'], bundle: true, minify: true, charset: 'utf8', format: 'iife', target: 'es2022', write: false, external: ['@anthropic-ai/sdk'] });
const logo = 'data:image/svg+xml;base64,' + r('public/mascot.svg').toString('base64'), js = out.outputFiles[0].text.replaceAll('mascot.svg', logo).replaceAll('</script', '<\\/script');
writeFileSync('docs/index.html', `<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>SMARTY</title><link rel="icon" href="${logo}"><style>${r('public/style.css')}</style></head><body><div id="app"></div><div id="toast" role="status" aria-live="polite"></div><script>${js}</script></body></html>`);
