/* Refuses a condition whose answer the types already give: node scripts/conditions.mjs [oxlint's options].

   The rule is typescript/no-unnecessary-condition (ADP-FLOW-005). It goes by types, and the compiler gives an entry of a
   list or a record the type of what it holds, also where there may be none; so the rule would refuse the very guards
   that such a read needs. Here it reads the code with noUncheckedIndexedAccess, under which an entry may be missing.

   Oxlint takes the compiler's options from the tsconfig.json nearest to a file, and reads a file which that one leaves
   out without any: also a page.tsx beside a page.ts, which no pattern of a tsconfig.json takes in. So it is given a copy
   of the sources, with one tsconfig.json that names every file.

   In JavaScript it also refuses `===` and `!==` between two things that are never of one type (Sonar's S3403), which
   the compiler refuses in TypeScript only. There two rules find it: the compiler's own error on such a comparison, and
   Oxlint's on one with undefined or null, read without noUncheckedIndexedAccess, as SonarQube reads it. A comparison of
   an entry itself, `list[0] === undefined`, is left. */
import { spawnSync } from 'node:child_process';
import { cpSync, mkdtempSync, readFileSync, rmSync, statSync, symlinkSync } from 'node:fs';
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
const SCRIPT = /\.(mjs|cjs|js)$/;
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
  const compilerOptions = {
    target: 'ES2022',
    module: 'ESNext',
    moduleResolution: 'Bundler',
    lib: ['ES2023', 'DOM', 'DOM.Iterable'],
    types: ['node'],
    strict: true,
    skipLibCheck: true,
    noEmit: true,
    allowJs: true,
    allowImportingTsExtensions: true,
    jsx: 'react-jsx',
    jsxImportSource: 'preact',
  };
  const config = join(copy, 'tsconfig.json');
  writeTextNow(
    config,
    JSON.stringify({ compilerOptions: { ...compilerOptions, noUncheckedIndexedAccess: true }, files }),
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
  const run = spawnSync(
    process.execPath,
    [oxlint, '--type-aware', '--disable-nested-config', ...process.argv.slice(2), ...READ],
    {
      cwd: copy,
      stdio: 'inherit',
    },
  );
  process.exitCode = run.status ?? 1;

  /* the comparisons in JavaScript */
  const output = { cwd: copy, encoding: 'utf8', maxBuffer: 1 << 28 };
  const scripts = files.filter(file => SCRIPT.test(file));
  writeTextNow(config, JSON.stringify({ compilerOptions, files: scripts }));
  const tsc = resolve('node_modules', 'typescript', 'bin', 'tsc');
  const compiled = spawnSync(
    process.execPath,
    [tsc, '--pretty', 'false', '--checkJs', '--noImplicitAny', 'false'],
    output,
  ).stdout;
  const unlike = compiled.split('\n').filter(line => line.includes('error TS2367:') && SCRIPT.test(line.split('(')[0]));
  const linted = spawnSync(
    process.execPath,
    [
      oxlint,
      '--type-aware',
      '--disable-nested-config',
      '-f',
      'json',
      '--ignore-pattern',
      '**/*.ts',
      '--ignore-pattern',
      '**/*.tsx',
      ...READ,
    ],
    output,
  ).stdout;
  for (const { message, help, filename, labels } of JSON.parse(linted).diagnostics) {
    if (!SCRIPT.test(filename) || !message.includes('no overlap')) {
      continue;
    }
    const { offset, length, line, column } = labels[0].span;
    const compared = readFileSync(join(copy, filename))
      .subarray(offset, offset + length)
      .toString();
    if (!/\][!=\s]+(?:undefined|null)$/.test(compared)) {
      unlike.push(`${filename}(${line},${column}): ${message} ${help}`);
    }
  }
  for (const said of unlike) {
    console.error(`S3403 ${said}`);
  }
  if (unlike.length) {
    process.exitCode = 1;
  }
} finally {
  rmSync(copy, { recursive: true, force: true });
}
