/* Bundles the unit tests and runs them with Node's own test runner: node test/unit/run.mjs [name] [--fast | --slow].

   The tests are in two sets. The slow set is the files that start git, mostly hundreds of times each, through the
   program and in a terminal: they say so with a line `// tag: real git` before their imports. The fast set is every
   other file; a file there whose program has a repository runs no git, through test/unit/no-git.ts. --fast runs the
   fast set, --slow the slow one, and neither runs both.

   How many test files run at once: TEST_CONCURRENCY where it is set, and otherwise twice the processors, up to eight.
   Most of a file's time is spent waiting, on git, on the disk and on what settles, so more files than processors finish
   sooner; Node's own choice, one fewer than the processors, is three on a runner of GitHub's and 31 on a computer with
   32, where the files then hold each other up and a test that measures how fast something is fails.

   How long a file may take: TEST_TIMEOUT where it is set, and otherwise five minutes. Node's --test-timeout bounds each
   test file as a whole, not each test in it, so the 30 seconds it was failed every test still running in a file that
   took longer, as files do on a computer that is busy with many at once.

   --browser-git runs the files of real git (real-git*.test.ts) once more with every row of git answered by the
   showcase's browser runner (test/unit/browser-runner.ts, etalii.adp spec 105, T015). */
import '../git-settings.mjs';
import { build } from 'esbuild';
import { spawnSync } from 'node:child_process';
import { readdirSync, readFileSync, rmSync } from 'node:fs';
import { availableParallelism } from 'node:os';

const given = process.argv.slice(2);
const only = given.find(arg => !arg.startsWith('--'));
const set = given.includes('--fast') ? 'fast' : given.includes('--slow') ? 'slow' : 'both';
const browserGit = given.includes('--browser-git');
const out = 'test/out/unit';
const slow = f => /^\/\/ tag: real git$/m.test(readFileSync(`test/unit/${f}`, 'utf8'));
const tests = readdirSync('test/unit').filter(
  f =>
    f.endsWith('.test.ts') &&
    (!only || f.includes(only)) &&
    (set === 'both' || (set === 'slow') === slow(f)) &&
    (!browserGit || f.startsWith('real-git')),
);
const concurrency = Number(process.env.TEST_CONCURRENCY) || Math.min(2 * availableParallelism(), 8);
const timeout = Number(process.env.TEST_TIMEOUT) || 300_000;
rmSync(out, { recursive: true, force: true });
await build({
  entryPoints: tests.map(f => `test/unit/${f}`),
  outdir: out,
  bundle: true,
  resolveExtensions: ['.ts', '.tsx', '.mjs', '.js', '.json'],
  packages: 'external',
  platform: 'node',
  format: 'esm',
  target: 'node22',
  sourcemap: 'inline',
  logLevel: 'warning',
  outExtension: { '.js': '.mjs' },
  ...(browserGit ? { inject: ['test/unit/browser-runner.ts'] } : {}),
});
const run = spawnSync(
  process.execPath,
  [
    '--test',
    `--test-concurrency=${concurrency}`,
    `--test-timeout=${timeout}`,
    '--enable-source-maps',
    ...tests.map(f => `${out}/${f.replace(/\.ts$/, '.mjs')}`),
  ],
  { stdio: 'inherit' },
);
process.exit(run.status ?? 1);
