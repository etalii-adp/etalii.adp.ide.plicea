/* Every tool can be taken away by removing its folder (review of 2026-12-07, findings 1 and 2): for each tool of the
   user portal's sets (ADP's, src/tools/adp-users/, and the GitHub set, src/tools/github/), a copy of the sources without the tool's folder (src/tools/adp-users/<tool>/, with its client/ and service/ folders),
   with the gatherers written again from the folders that are left (tools.mjs), passes the type check of the pages, the
   storage, the program and the tests. The tests of one tool alone are in its folder (src/tools/adp-users/<tool>/tests/) and
   go with it; a test of test/unit/ that still knows a tool fails here. A tool that fails names a file outside its folder that knows it.
   What is left is then run as well (test/tools/run-without.mjs): a project of every recipe of every size of the New
   Project wizard and every example, opened, failing on any error or warning that is logged.

   node test/tools/removable.mjs [tool ...]   every tool, or the ones named; TOOLS_AT_ONCE sets how many at a time,
   TOOLS_SHARD=k/n which part of them

   A tool may be made of another tool: it says so in its kind.ts (export const needs = [{ tool: '<folder>', ... }]),
   and is taken away with a tool it needs that is not optional. A tool without a kind says it in its tool.ts. A folder
   names a tool of any set (etalii.adp spec 113, research R3): tools.mjs holds that no two sets have a tool of the same
   name. A library of a set (src/tools/<set>/_lib/<name>/) is named in the libraries of the tools that use it, and goes
   with the last of them.
   A tool may also work with another tool without being made of it, as the tools that share their documents work with
   collaborate: it imports nothing of it, and the tests that need both are in its tests/with-<tool>/, which go with
   the other tool.

   Every tool can be taken away (etalii.adp spec 110, SC-001): there is no list of tools that cannot. The
   system tools (src/tools/system.ts) cannot be taken away and are not tried. */
import { execFile } from 'node:child_process';
import { cpSync, existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, symlinkSync } from 'node:fs';
import { cpus, tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { promisify } from 'node:util';
import { copyOwn } from '../../scripts/own-files.mjs';
import { writeGatherers } from '../../scripts/tools.mjs';
import { librariesIn, needsIn } from '../../scripts/tool-needs.mjs';

const run = promisify(execFile);
const ROOT = resolve('.');
/* the sets of the user portal, whose gatherers tools.mjs writes, and the tools other tools are made of, which every
   portal is given (etalii.adp spec 113) */
const SETS = ['src/tools/adp-users', 'src/tools/github', 'src/tools/base', 'src/tools/ide'];
/* what is no tool in the folder of the set: the gatherers of each side, and the base's generic designers */
const SIDES = new Set(['client', 'service', 'designers']);
/* what is copied of the repository: what the type check reads */
/* what the tests of test/unit/ read of the other folders of test/ */
const TEST_READS = ['test/errors', 'test/git', 'test/support', 'test/git-settings.mjs', 'test/temp-folder.mjs'];
const COPIED = [
  'src',
  /* the scripts: own-files.mjs, and what a test of the versions of tools makes packages with
     (test/unit/tool-versions.test.ts) */
  'scripts',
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
  ['-p', 'src/core/service/workspace'],
  /* and the tests: those of a tool alone are in its folder (src/tools/<set>/<tool>/tests/) and go with it, so what
     fails here is a test of test/unit/ that knows the tool */
  ['-p', 'test'],
];

/* the set of each tool, by its folder */
const setOf = new Map(
  SETS.flatMap(set =>
    existsSync(set)
      ? readdirSync(set, { withFileTypes: true })
          .filter(one => one.isDirectory() && !SIDES.has(one.name) && !one.name.startsWith('_'))
          .map(one => [one.name, set])
      : [],
  ),
);
/* the system tools (system: true in their kind.ts, named in src/tools/system.ts) cannot be taken away, and are
   not tried */
/* what a tool says of itself: its kind.ts, or its tool.ts where it has no kind (etalii.adp spec 113, FR-007) */
const said = folder => {
  const kind = join(setOf.get(folder), folder, 'kind.ts');
  return readFileSync(existsSync(kind) ? kind : join(setOf.get(folder), folder, 'tool.ts'), 'utf8');
};
const isSystem = folder => /^\s*system: true,/m.test(said(folder));
const folders = [...setOf.keys()].filter(folder => !isSystem(folder)).sort();
/* the tools each tool cannot run without, as its kind.ts says (scripts/tool-needs.mjs): an optional one stays */
const needs = new Map(
  folders.map(folder => [
    folder,
    needsIn(said(folder))
      .filter(need => !need.optional)
      .map(need => need.tool),
  ]),
);
/* the libraries of its set each tool uses */
const librariesUsed = new Map(folders.map(folder => [folder, librariesIn(said(folder))]));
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

/* The libraries of a set (src/tools/<set>/_lib/<name>/) that go with the tools that are taken away: each that the
   needs of some tool name, and of no tool that stays (etalii.adp spec 110, FR-027) */
const libraries = SETS.flatMap(set =>
  existsSync(join(set, '_lib'))
    ? readdirSync(join(set, '_lib'), { withFileTypes: true })
        .filter(one => one.isDirectory())
        .map(one => ({ name: one.name, path: join(set, '_lib', one.name) }))
    : [],
);
function librariesGone(gone) {
  return libraries
    .filter(library => {
      const users = [...librariesUsed].filter(([, list]) => list.includes(library.name)).map(([one]) => one);
      return users.length > 0 && users.every(one => gone.includes(one));
    })
    .map(library => library.path);
}

async function without(folder) {
  const gone = withDependents(folder);
  const copy = mkdtempSync(join(tmpdir(), `plicea-without-${folder}-`));
  try {
    for (const one of COPIED) cpSync(join(ROOT, one), join(copy, one), { recursive: true });
    symlinkSync(join(ROOT, 'node_modules'), join(copy, 'node_modules'), 'dir');
    for (const one of gone) rmSync(join(copy, setOf.get(one), one), { recursive: true, force: true });
    for (const library of librariesGone(gone)) rmSync(join(copy, library), { recursive: true, force: true });
    /* the tests of the tools that are left that need a tool that is gone (tests/with-<tool>/) go with it */
    for (const one of gone)
      for (const [other, set] of setOf)
        rmSync(join(copy, set, other, 'tests', `with-${one}`), { recursive: true, force: true });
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

/* The tools of the base (etalii.adp spec 113, FR-022): taking one away takes no other tool with it. The tools that share
   their documents work without collaborate, which hands them what their forms are made with (SharingKit); without it
   they share nothing. A tool that needs one, and not optionally, changes this list. */
const MADE_OF = {
  collaborate: [],
  'git-storage': [],
};
for (const [folder, expected] of Object.entries(MADE_OF)) {
  if (!folders.includes(folder)) continue;
  const gone = withDependents(folder)
    .filter(one => one !== folder)
    .sort();
  if (JSON.stringify(gone) !== JSON.stringify(expected))
    throw new Error(`${folder} takes ${gone.join(', ') || 'nothing'} with it, not ${expected.join(', ') || 'nothing'}`);
}

const asked = process.argv.slice(2);
for (const one of asked) if (!folders.includes(one)) throw new Error(`${one} is not a tool of ${SETS.join(' or ')}`);
/* TOOLS_SHARD=k/n tries every n-th tool from the k-th on, so that n runners share the tools (the Build workflow) */
const [shard, shards] = (process.env.TOOLS_SHARD ?? '1/1').split('/').map(Number);
if (!(shards >= 1 && shard >= 1 && shard <= shards))
  throw new Error(`TOOLS_SHARD is k/n with 1 <= k <= n, not ${process.env.TOOLS_SHARD}`);
const queue = [...(asked.length ? asked : folders)].filter((_, i) => i % shards === shard - 1);
const atOnce = Number(process.env.TOOLS_AT_ONCE) || Math.max(1, Math.min(4, cpus().length));
const results = [];
await Promise.all(
  Array.from({ length: atOnce }, async () => {
    while (queue.length) results.push(await without(queue.shift()));
  }),
);
let failures = 0;
for (const { folder, gone, failed } of results.sort((a, b) => a.folder.localeCompare(b.folder))) {
  const others = gone.filter(one => one !== folder);
  const also = others.length
    ? ` (with ${others.join(', ')}, which ${others.length > 1 ? 'are' : 'is'} made of it)`
    : '';
  if (!failed.length) {
    console.log(`ok    ${folder}${also}`);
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
console.log(`${results.length - failures} of ${results.length} tools can be taken away by removing their folders`);
process.exit(failures ? 1 : 0);
