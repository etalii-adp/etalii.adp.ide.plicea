/* What the package of the Jupyter library carries beside its code (scripts/tool-package.mjs runs a tool's assets.mjs into
   the package's assets/ folder): Python in the page as etalii.adp spec 123 asks for it (FR-042, FR-043, research R5,
   R10). That is Pyodide's own files as its package of npm holds them (pyodide.mjs, pyodide.asm.mjs, pyodide.asm.wasm,
   python_stdlib.zip), the wheels of numpy, pandas, matplotlib and micropip with what they depend on, a lock file that
   names those alone, and the worker the page starts (pyodide/worker.ts, with kernel.py in it).

   The wheels are not on npm: each is taken from Pyodide's CDN at the version of the package of npm, else from the
   archive of the same release on GitHub, whose SHA-256 is pinned here, and each is held to the SHA-256 Pyodide's own
   lock file gives it. What was fetched is kept in node_modules/.cache, so a second build fetches nothing. */
import { build } from 'esbuild';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { copyFileSync, existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { programOf } from '../../../../../scripts/programs.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));

/* the packages a notebook in the page has without installing them, as the examples use them (FR-043) */
export const HELD = ['numpy', 'pandas', 'matplotlib', 'micropip'];
/* Pyodide's own files, as its package of npm holds them */
const CORE = ['pyodide.mjs', 'pyodide.asm.mjs', 'pyodide.asm.wasm', 'python_stdlib.zip'];
/* the archive of the release on GitHub, and its SHA-256 */
const ARCHIVE = {
  name: 'pyodide-314.0.8.tar.bz2',
  sha256: 'ce4ac9b450c22b1cee278ddda7c12ee5b83acb1f967d0675fff189be6739e574',
  url: version => `https://github.com/pyodide/pyodide/releases/download/${version}/pyodide-${version}.tar.bz2`,
};
const CDN = (version, file) => `https://cdn.jsdelivr.net/pyodide/v${version}/full/${file}`;

const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');

/** The packages HELD needs, with what they depend on, as Pyodide's lock file names them. */
export function heldPackages(lock) {
  const held = new Map();
  const visit = name => {
    const key = name.toLowerCase();
    if (held.has(key)) {
      return;
    }
    const found = lock.packages[key];
    if (!found) {
      throw new Error(`Pyodide's lock file has no package ${name}`);
    }
    held.set(key, found);
    for (const one of found.depends) {
      visit(one);
    }
  };
  HELD.forEach(visit);
  return held;
}

async function fetched(url) {
  const answer = await fetch(url);
  if (!answer.ok) {
    throw new Error(`${url}: ${answer.status} ${answer.statusText}`);
  }
  return Buffer.from(await answer.arrayBuffer());
}

/* the wheels, each held to its SHA-256, into the cache: from the CDN, else from the release's archive */
async function cachedWheels(version, packages, cache) {
  mkdirSync(cache, { recursive: true });
  const missing = [...packages.values()].filter(
    one => !existsSync(join(cache, one.file_name)) || sha256(readFileSync(join(cache, one.file_name))) !== one.sha256,
  );
  const left = [];
  for (const one of missing) {
    try {
      const bytes = await fetched(CDN(version, one.file_name));
      if (sha256(bytes) !== one.sha256) {
        throw new Error(`${one.file_name} is not the file Pyodide's lock file names`);
      }
      writeFileSync(join(cache, one.file_name), bytes);
    } catch {
      left.push(one);
    }
  }
  if (!left.length) {
    return;
  }
  const archive = join(cache, ARCHIVE.name);
  if (!existsSync(archive) || sha256(readFileSync(archive)) !== ARCHIVE.sha256) {
    const bytes = await fetched(ARCHIVE.url(version));
    if (sha256(bytes) !== ARCHIVE.sha256) {
      throw new Error(`${ARCHIVE.name} is not the archive whose SHA-256 assets.mjs pins`);
    }
    writeFileSync(`${archive}.part`, bytes);
    renameSync(`${archive}.part`, archive);
  }
  const into = join(cache, 'archive');
  mkdirSync(into, { recursive: true });
  execFileSync(programOf('tar').command, ['-xjf', archive, '-C', into, ...left.map(one => `pyodide/${one.file_name}`)]);
  for (const one of left) {
    const bytes = readFileSync(join(into, 'pyodide', one.file_name));
    if (sha256(bytes) !== one.sha256) {
      throw new Error(`${one.file_name} of the archive is not the file Pyodide's lock file names`);
    }
    writeFileSync(join(cache, one.file_name), bytes);
  }
}

/** Fetches the wheels into the cache where they are not there yet; answers the cache, what Pyodide's package of npm is
    and the packages held. */
export async function ensureWheels(root) {
  const npm = join(root, 'node_modules', 'pyodide');
  const { version } = JSON.parse(readFileSync(join(npm, 'package.json'), 'utf8'));
  const lock = JSON.parse(readFileSync(join(npm, 'pyodide-lock.json'), 'utf8'));
  const packages = heldPackages(lock);
  const cache = join(root, 'node_modules', '.cache', 'plicea-pyodide', version);
  await cachedWheels(version, packages, cache);
  return { cache, npm, lock, packages };
}

/** Writes the assets into a folder of the package: pyodide/ with Pyodide, the wheels and their lock file, and worker.js. */
export async function writeAssets(into, { root }) {
  const { cache, npm, lock, packages } = await ensureWheels(root);
  const pyodide = join(into, 'pyodide');
  mkdirSync(pyodide, { recursive: true });
  for (const file of CORE) {
    copyFileSync(join(npm, file), join(pyodide, file));
  }
  for (const one of packages.values()) {
    copyFileSync(join(cache, one.file_name), join(pyodide, one.file_name));
  }
  /* a lock file that names what is there, so that a package that is not is refused without a fetch */
  writeFileSync(
    join(pyodide, 'pyodide-lock.json'),
    JSON.stringify({ info: lock.info, packages: Object.fromEntries(packages) }) + '\n',
  );
  await build({
    entryPoints: [join(HERE, 'pyodide', 'worker.ts')],
    bundle: true,
    format: 'esm',
    platform: 'browser',
    target: 'es2022',
    minify: true,
    legalComments: 'none',
    logLevel: 'silent',
    loader: { '.py': 'text' },
    outfile: join(into, 'worker.js'),
    plugins: [
      {
        name: 'pyodide',
        setup(on) {
          on.onResolve({ filter: /^pyodide$/ }, () => ({ path: './pyodide/pyodide.mjs', external: true }));
        },
      },
    ],
  });
}
