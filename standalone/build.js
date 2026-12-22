// Builds the single-file version into docs/index.html (also usable with GitHub Pages).
import { build } from 'esbuild'; import { gzipSync, gunzipSync } from 'node:zlib'; import { readFileSync as r, writeFileSync } from 'node:fs';
const out = await build({ entryPoints: ['standalone/main.js'], bundle: true, minify: true, charset: 'utf8', format: 'iife', target: 'es2022', write: false, external: ['@anthropic-ai/sdk'] });
const logo = 'data:image/svg+xml;base64,' + r('public/mascot.svg').toString('base64'), js = out.outputFiles[0].text.replaceAll('mascot.svg', logo).replaceAll('</script', '<\\/script');
// The engine defines a global that the worker then uses, so nothing is downloaded at run time.
const nm = 'node_modules/', zip = b => gzipSync(b, { level: 9 }).toString('base64'), data = l => zip(gunzipSync(r(`${nm}@tesseract.js-data/${l}/4.0.0_best_int/${l}.traineddata.gz`)));
const blobs = { engine: zip(Buffer.concat([r(nm + 'tesseract.js-core/tesseract-core-simd-lstm.wasm.js'), Buffer.from('\n;self.TesseractCore=TesseractCore;\n'), r(nm + 'tesseract.js/dist/worker.min.js')])), fra: data('fra'), ara: data('ara') };
const embed = Object.entries(blobs).map(([k, v]) => `<script type="text/plain" id="ocr-${k}">${v}</script>`).join('');
writeFileSync('docs/index.html', `<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>SMARTY</title><link rel="icon" href="${logo}"><style>${r('public/style.css')}</style></head><body><div id="app"></div><div id="toast" role="status" aria-live="polite"></div>${embed}<script>${js}</script></body></html>`);
