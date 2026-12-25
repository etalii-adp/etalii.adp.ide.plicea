/* Fetches the language service of the ADP tool language (etalii.adp spec 035) for Plicea (etalii.adp spec 126,
   FR-040): the WebAssembly build of `atd-lsp` with its JavaScript glue, from the desktop host's release that
   atd-lsp.lock names. The archive is held to the SHA-256 the lock states before anything of it is kept. Kept beside
   this script, and not committed, are the build itself (adp_atd_lsp_bg.wasm), its licence, and glue.js: the glue as a
   module that is handed the bytes (start), since the release's glue is made for Node.js and reads the file beside it,
   which no worker of a browser can. Nothing else of the glue is changed, and a glue of another shape is refused.

     node fetch.mjs               fetches and unpacks
     node fetch.mjs --if-missing  does nothing where that release is unpacked already

   ATD_RELEASE_DIR takes the archive from a folder instead of downloading it, for a build without network; it is
   checked all the same. */
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { unzipSync } from 'fflate';

const here = dirname(fileURLToPath(import.meta.url));
const lock = JSON.parse(readFileSync(join(here, 'atd-lsp.lock'), 'utf8'));
const stamp = join(here, '.release');
const KEPT = ['adp_atd_lsp_bg.wasm', 'glue.js', 'LICENSE'];
const fail = why => {
  console.error(`The language service of the ADP tool language was not fetched. ${why}`);
  process.exit(1);
};

if (
  process.argv.includes('--if-missing') &&
  existsSync(stamp) &&
  readFileSync(stamp, 'utf8').trim() === `${lock.release} ${lock.sha256}` &&
  KEPT.every(name => existsSync(join(here, name)))
) {
  process.exit(0);
}

let archive;
if (process.env.ATD_RELEASE_DIR) {
  archive = readFileSync(join(process.env.ATD_RELEASE_DIR, lock.file));
} else {
  const address = `https://github.com/${lock.repository}/releases/download/${lock.release}/${lock.file}`;
  const answered = await globalThis
    .fetch(address)
    .catch((/** @type {unknown} */ error) => fail(`${address}: ${String(error)}`));
  if (!answered.ok) {
    fail(`${address} answered ${answered.status}.`);
  }
  archive = Buffer.from(await answered.arrayBuffer());
}
const actual = createHash('sha256').update(archive).digest('hex');
if (actual !== lock.sha256) {
  fail(`${lock.file} of ${lock.release} has SHA-256 ${actual}; atd-lsp.lock states ${lock.sha256}.`);
}
const files = unzipSync(new Uint8Array(archive));
const text = name => new TextDecoder().decode(files[name] ?? fail(`${lock.file} holds no ${name}.`));

/* the glue as a module that is handed the bytes: its two exports and the lines that read the file are taken out, and
   nothing else */
const EXPORTS = /^exports\.(WasmServer|WasmTools) = \1;\n/gm;
const READS = `const wasmPath = \`\${__dirname}/adp_atd_lsp_bg.wasm\`;
const wasmBytes = require('fs').readFileSync(wasmPath);
const wasmModule = new WebAssembly.Module(wasmBytes);
let wasmInstance = new WebAssembly.Instance(wasmModule, __wbg_get_imports());
let wasm = wasmInstance.exports;
wasm.__wbindgen_start();
`;
const STARTS = `let wasm;
/** Starts the build from its bytes, once: before it nothing of the glue may be called. */
export function start(bytes) {
  if (!wasm) {
    wasm = new WebAssembly.Instance(new WebAssembly.Module(bytes), __wbg_get_imports()).exports;
    wasm.__wbindgen_start();
  }
}
export { WasmServer };
`;
const glue = text('adp_atd_lsp.js').replaceAll('\r\n', '\n');
if ((glue.match(EXPORTS) ?? []).length !== 2 || !glue.endsWith(READS)) {
  fail(
    `The glue of ${lock.release} is of another shape than this script knows: fetch.mjs is to be brought up to date.`,
  );
}
const module = glue.slice(0, -READS.length).replace(EXPORTS, '') + STARTS;
if (/\brequire\(|__dirname|\bexports\./.test(module)) {
  fail(`The glue of ${lock.release} needs Node.js in more places than this script takes out.`);
}
writeFileSync(
  join(here, 'glue.js'),
  `/* Written by fetch.mjs from adp_atd_lsp.js of ${lock.release}: never edited. */\n${module}`,
);
writeFileSync(join(here, 'adp_atd_lsp_bg.wasm'), files['adp_atd_lsp_bg.wasm'] ?? fail(`${lock.file} holds no build.`));
writeFileSync(join(here, 'LICENSE'), text('LICENSE'));
writeFileSync(stamp, `${lock.release} ${lock.sha256}\n`);
console.log(`${lock.file} of ${lock.release} verified and unpacked to ${here}`);
