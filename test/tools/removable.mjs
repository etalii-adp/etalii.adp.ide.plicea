/* Every tool can be taken away by removing its folder (review of 2026-12-07, findings 1 and 2): for each tool of the
   user portal's sets (ADP's, src/tools/adp/, and the GitHub set, src/tools/github/), a copy of the sources without the tool's folder (src/tools/adp/<tool>/, with its client/ and service/ folders),
   with the gatherers written again from the folders that are left (tools.mjs), passes the type check of the pages, the
   storage, the program and the tests. The tests of one tool alone are in its folder (src/tools/adp/<tool>/tests/) and
   go with it; a test of test/unit/ that still knows a tool fails here. A tool that fails names a file outside its folder that knows it.
   What is left is then run as well (test/tools/run-without.mjs): a project of every recipe of every size of the New
   Project wizard and every example, opened, failing on any error or warning that is logged.

   node test/tools/removable.mjs [tool ...]   every tool, or the ones named; TOOLS_AT_ONCE sets how many at a time

   A tool may be made of another tool: it says so in its tools-kind.ts (export const needs = ['<folder>', ...]), and
   is taken away with the tool it needs.

   The tools that cannot be taken away yet are in removable.json, each with what still knows it outside its folders.
   One of them that can be taken away now fails this too, so that it is taken off the list and stays removable. The
   system tools (src/tools/system.ts) cannot be taken away and are not tried. */
import { execFile } from 'node:child_process';
import { cpSync, existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, symlinkSync } from 'node:fs';
import { cpus, tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { promisify } from 'node:util';
import { copyOwn } from '../../own-files.mjs';
import { writeGatherers } from '../../tools.mjs';

const run = promisify(execFile);
const ROOT = resolve('.');
/* the sets of the user portal, whose gatherers tools.mjs writes */
const SETS = ['src/tools/adp', 'src/tools/github'];
/* what is no tool in the folder of the set: the gatherers of each side */
const SIDES = new Set(['client', 'service']);
/* what is copied of the repository: what the type check reads */
/* what the tests of test/unit/ read of the other folders of test/ */
const TEST_READS = [
  'test/errors',
  'test/git',
  'test/support',
  'test/git-settings.mjs',
  'test/temp-folder.mjs',
  'relay',
];
const COPIED = [
  'src',
  'own-files.mjs',
  'test/tools',
  'tsconfig.json',
  '.prettierrc.json',
  'package.json',
  'test/unit',
  'test/tsconfig.json',
  ...TEST_READS,
];
/* the type checks of what is left: the pages and the storage, and the program (the worker that clones in a page knows
   no tool) */
const CHECKS = [
  ['-p', '.'],
  ['-p', 'src/service/workspace'],
  /* and the tests: those of a tool alone are in its folder (src/tools/<set>/<tool>/tests/) and go with it, so what
     fails here is a test of test/unit/ that knows the tool */
  ['-p', 'test'],
];

/* the set of each tool, by its folder */
const setOf = new Map(
  SETS.flatMap(set =>
    existsSync(set)
      ? readdirSync(set, { withFileTypes: true })
          .filter(one => one.isDirectory() && !SIDES.has(one.name))
          .map(one => [one.name, set])
      : [],
  ),
);
/* the system tools (system: true in their tools-kind.ts, named in src/tools/system.ts) cannot be taken away, and are
   not tried */
const isSystem = folder =>
  /^\s*system: true,/m.test(readFileSync(join(setOf.get(folder), folder, 'disk/tools-kind.ts'), 'utf8'));
const folders = [...setOf.keys()].filter(folder => !isSystem(folder)).sort();
/* the tools each tool is made of, as its tools-kind.ts says */
const needs = new Map(
  folders.map(folder => {
    const text = readFileSync(join(setOf.get(folder), folder, 'disk/tools-kind.ts'), 'utf8');
    const list = text.match(/^export const needs = \[([^\]]*)\]/m)?.[1] ?? '';
    return [folder, [...list.matchAll(/'([\w-]+)'/g)].map(m => m[1])];
  }),
);
/* a tool and every tool that is made of it, as far as it goes */
function withDependents(folder) {
  const gone = new Set([folder]);
  for (let grew = true; grew;) {
    grew = false;
    for (const [one, list] of needs)
      if (!gone.has(one) && list.some(need => gone.has(need))) {
        gone.add(one);
        grew = true;
      }
  }
  return [...gone];
}

async function without(folder) {
  const gone = withDependents(folder);
  const copy = mkdtempSync(join(tmpdir(), `plicea-without-${folder}-`));
  try {
    for (const one of COPIED) cpSync(join(ROOT, one), join(copy, one), { recursive: true });
    symlinkSync(join(ROOT, 'node_modules'), join(copy, 'node_modules'), 'dir');
    for (const one of gone) rmSync(join(copy, setOf.get(one), one), { recursive: true, force: true });
    await writeGatherers({ root: copy });
    const failed = [];
    for (const check of CHECKS) {
      if (!existsSync(join(copy, check[1] === '.' ? 'tsconfig.json' : join(check[1], 'tsconfig.json')))) continue;
      try {
        await run(process.execPath, [join(ROOT, 'node_modules/typescript/bin/tsc'), '--noEmit', ...check], {
          cwd: copy,
          maxBuffer: 1 << 24,
        });
      } catch (e) {
        failed.push(
          ...String(e.stdout)
            .split('\n')
            .filter(line => /^(src|test)\//.test(line)),
        );
      }
    }
    /* and what is left runs: a project of every recipe of every size, and every example, with every level and
       document read, logs no error and no kind that is asked for and is not there (test/tools/run-without.mjs) */
    if (!failed.length) {
      await copyOwn(join(ROOT, 'examples'), join(copy, 'examples'));
      try {
        await run(process.execPath, ['test/tools/run-without.mjs'], { cwd: copy, maxBuffer: 1 << 24 });
      } catch (e) {
        failed.push(
          ...`${e.stderr}`
            .split('\n')
            .filter(line => line.trim())
            .slice(0, 8)
            .map(line => `run without it: ${line}`),
        );
      }
    }
    return { folder, gone, failed: [...new Set(failed)] };
  } finally {
    rmSync(copy, { recursive: true, force: true });
  }
}

const asked = process.argv.slice(2);
for (const one of asked) if (!folders.includes(one)) throw new Error(`${one} is not a tool of ${SETS.join(' or ')}`);
const queue = [...(asked.length ? asked : folders)];
const atOnce = Number(process.env.TOOLS_AT_ONCE) || Math.max(1, Math.min(4, cpus().length));
const results = [];
await Promise.all(
  Array.from({ length: atOnce }, async () => {
    while (queue.length) results.push(await without(queue.shift()));
  }),
);
const KNOWN = JSON.parse(readFileSync(new URL('./removable.json', import.meta.url), 'utf8'));
for (const one of Object.keys(KNOWN))
  if (!folders.includes(one)) throw new Error(`removable.json names ${one}, no tool`);
let failures = 0;
let known = 0;
for (const { folder, gone, failed } of results.sort((a, b) => a.folder.localeCompare(b.folder))) {
  const others = gone.filter(one => one !== folder);
  const also = others.length
    ? ` (with ${others.join(', ')}, which ${others.length > 1 ? 'are' : 'is'} made of it)`
    : '';
  if (!failed.length && Object.hasOwn(KNOWN, folder)) {
    failures++;
    console.log(`FAIL  ${folder}${also} can be taken away now: take it off test/tools/removable.json`);
    continue;
  }
  if (!failed.length) {
    console.log(`ok    ${folder}${also}`);
    continue;
  }
  if (Object.hasOwn(KNOWN, folder)) {
    known++;
    console.log(`known ${folder}${also}: ${KNOWN[folder]}`);
    continue;
  }
  failures++;
  const ran = failed.filter(line => line.startsWith('run without it: '));
  const files = [...new Set(failed.filter(line => !ran.includes(line)).map(line => line.replace(/\(.*$/, '')))];
  console.log(
    `FAIL  ${folder}${also}: ${files.length ? `${files.length} files outside its folders know it` : 'what is left logs that it is missing'}`,
  );
  for (const line of failed.slice(0, 8)) console.log(`      ${line.slice(0, 200)}`);
}
console.log(
  `${results.length - failures - known} of ${results.length} tools can be taken away by removing their folders; ${known} are known not to yet`,
);
process.exit(failures ? 1 : 0);
