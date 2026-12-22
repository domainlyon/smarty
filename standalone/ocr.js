// Offline text recognition. The engine and language data are embedded in the page (see build.js), gzipped and base64-encoded.
import { createWorker } from 'tesseract.js';
const bytes = id => { const s = atob(document.getElementById(id).textContent), u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); return u; };
const unzip = id => new Response(new Blob([bytes(id)]).stream().pipeThrough(new DecompressionStream('gzip'))).blob();
// tesseract.js downloads "<code>.traineddata" from inside its worker. The data is placed in the worker script instead, behind fetch:
// a page opened from disk may not fetch blob URLs, and passing {code, data} to createWorker fails in v7.
const prelude = code => `const D="${document.getElementById('ocr-' + code).textContent}";self.fetch=async()=>new Response(Uint8Array.from(atob(D),c=>c.charCodeAt(0)));\n`;
let engine, onProgress = () => {}; const workers = {};
const start = async code => {
  const workerPath = URL.createObjectURL(new Blob([prelude(code), await (engine ??= unzip('ocr-engine'))], { type: 'text/javascript' }));
  return createWorker(code, 1, { workerPath, workerBlobURL: false, langPath: 'https://embedded.invalid', cacheMethod: 'none', gzip: false, logger: m => { if (m.status === 'recognizing text') onProgress(m.progress); } });
};
globalThis.SMARTY_OCR = async (image, lang, progress) => {
  const code = lang === 'ar' ? 'ara' : 'fra'; let timer; // the French model also reads English
  onProgress = progress;
  const read = async () => (await (await (workers[code] ??= start(code))).recognize(image)).data.text.trim();
  try { return await Promise.race([read(), new Promise((_, no) => { timer = setTimeout(() => no(new Error('ocr timeout')), 90000); })]); }
  catch (e) { delete workers[code]; throw e; } finally { clearTimeout(timer); }
};
