/* Walks the built pages (dist/pages/) and writes the trace: node record.mjs <dist> <out.json> [backend]. A name that ends in
   .br is written as brotli. */
import { writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { brotliCompressSync, constants } from 'node:zlib';
import { chromium } from 'playwright';
import { serve } from './serve.mjs';
import { normalise, walk } from './walk.mjs';

const [dist, out, backend] = process.argv.slice(2);
const site = await serve(resolve(dist));
const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
const { trace, problems } = await walk(await context.newPage(), site.url, { backend });
await browser.close();
await site.close();
const text = JSON.stringify(normalise(trace), null, 1);
const packed = { [constants.BROTLI_PARAM_QUALITY]: 11, [constants.BROTLI_PARAM_LGWIN]: 24 };
await writeFile(out, out.endsWith('.br') ? brotliCompressSync(text, { params: packed }) : text);
console.log(`${trace.length} steps, ${problems.length} problems`);
for (const p of problems) {
  console.log('  ' + p);
}
process.exit(problems.length ? 1 : 0);
