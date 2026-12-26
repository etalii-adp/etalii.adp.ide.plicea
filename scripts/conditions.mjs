/* Refuses a condition whose answer the types already give: node scripts/conditions.mjs [oxlint's options].

   The rule is typescript/no-unnecessary-condition (ADP-FLOW-005). It goes by types, and the compiler gives an entry of a
   list or a record the type of what it holds, also where there may be none; so the rule would refuse the very guards
   that such a read needs. Here it reads the code with noUncheckedIndexedAccess, under which an entry may be missing.

   Oxlint takes the compiler's options from the tsconfig.json nearest to a file, and reads a file which that one leaves
   out without any: also a page.tsx beside a page.ts, which no pattern of a tsconfig.json takes in. So it is given a copy
   of the sources, with one tsconfig.json that names every file. */
import { spawnSync } from 'node:child_process';
import { cpSync, mkdtempSync, rmSync, statSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { writeTextNow } from './files.mjs';

const RULE = 'typescript/no-unnecessary-condition';
const READ = ['src', 'scripts', 'test', '.github'];
const CODE = /\.(ts|tsx|mts|cts|mjs|cjs|js|json|css)$/;
const COMPILED = /\.(ts|tsx|mts|cts|mjs|cjs|js)$/;
const WRITTEN = /[\\/](node_modules|out|dist|bin|obj)$/;

/** @type {string[]} */
const files = [];
const isCopied = (/** @type {string} */ path) =>
  !WRITTEN.test(path) && !path.endsWith('tsconfig.json') && (CODE.test(path) || statSync(path).isDirectory());
const taken = (/** @type {string} */ path) => {
  const is = isCopied(path);
  if (is && COMPILED.test(path)) {
    files.push(path);
  }
  return is;
};

const copy = mkdtempSync(join(tmpdir(), 'plicea-conditions-'));
try {
  for (const folder of READ) {
    cpSync(folder, join(copy, folder), { recursive: true, filter: taken });
  }
  symlinkSync(resolve('node_modules'), join(copy, 'node_modules'), 'junction');
  writeTextNow(
    join(copy, 'tsconfig.json'),
    JSON.stringify({
      compilerOptions: {
        target: 'ES2022',
        module: 'ESNext',
        moduleResolution: 'Bundler',
        lib: ['ES2023', 'DOM', 'DOM.Iterable'],
        types: ['node'],
        strict: true,
        noUncheckedIndexedAccess: true,
        skipLibCheck: true,
        noEmit: true,
        allowJs: true,
        allowImportingTsExtensions: true,
        jsx: 'react-jsx',
        jsxImportSource: 'preact',
      },
      files,
    }),
  );
  writeTextNow(
    join(copy, '.oxlintrc.json'),
    JSON.stringify({
      plugins: ['typescript'],
      categories: { correctness: 'off' },
      rules: { [RULE]: 'error' },
      /* the fetched glue is wasm-bindgen's */
      ignorePatterns: ['**/gen/**', '**/server/glue.js'],
    }),
  );
  const oxlint = resolve('node_modules', 'oxlint', 'bin', 'oxlint');
  const run = spawnSync(process.execPath, [oxlint, '--type-aware', ...process.argv.slice(2), ...READ], {
    cwd: copy,
    stdio: 'inherit',
  });
  process.exitCode = run.status ?? 1;
} finally {
  rmSync(copy, { recursive: true, force: true });
}
