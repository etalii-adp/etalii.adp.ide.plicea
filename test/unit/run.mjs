/* Bundles the unit tests and runs them with Node's own test runner: node test/unit/run.mjs [name] [--fast | --slow] [--shared].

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

   A file that holds what it does to a time, as a write within a second, says so with a line `// tag: timing`: those files
   run after the others, one at a time (TEST_TIMING_CONCURRENCY where it is set), since beside seven others on a runner
   of four processors a write of theirs waited for seconds now and then.

   --browser-git runs the files of real git (real-git*.test.ts) once more with every row of git answered by the
   online version's browser's git (test/unit/browser-runner.ts, etalii.adp spec 105, T015). */
import '../git-settings.mjs';
import { build } from 'esbuild';
import { versionOf } from '../../scripts/tool-needs.mjs';
import { bytesFromDisk, toolSources } from '../../scripts/tools.mjs';
import { execFileSync, spawn } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { basename, dirname } from 'node:path';
import { availableParallelism } from 'node:os';

const given = process.argv.slice(2);
const only = given.find(arg => !arg.startsWith('--'));
const set = given.includes('--fast') ? 'fast' : given.includes('--slow') ? 'slow' : 'both';
const browserGit = given.includes('--browser-git');
/* --shared runs the tests of what is no one tool's (test/unit/) and not those of the tools' folders */
const shared = given.includes('--shared');
/* UNIT_TOOLS names, separated by spaces, the tools whose tests run beside those of test/unit/: the Build workflow sets
   it on a pull request that changed the folders of some tools and nothing else (.github/select-tests.mjs), to the
   changed tools and every tool that needs one of them, or - for none. Unset or *, the tests of every tool run. */
const unitTools = process.env.UNIT_TOOLS?.trim();
const chosen = !unitTools || unitTools === '*' ? undefined : new Set(unitTools.split(/\s+/));
const out = 'test/out/unit';
/* where the tests are: test/unit/, and the tests/ folder of each tool (src/tools/<set>/<tool>/<version>/tests/), which holds the
   tests of that tool alone and goes with it when the tool is taken away. A test is named by its file, in whichever
   folder it is, so no two have one name. */
const SETS = 'src/tools';
/* the folders of the tools below a folder of tools, each that of the version Plicea is built with
   (src/tools/<set>/<tool>/<version>/, tool-needs.mjs): a folder with a folder of a version is a tool, and one without
   holds tools (src/tools/external/github/) */
const toolsIn = folder =>
  readdirSync(folder, { withFileTypes: true })
    .filter(one => one.isDirectory() && !one.name.startsWith('_'))
    .flatMap(one => {
      const version = versionOf(`${folder}/${one.name}`);
      return version ? [`${folder}/${one.name}/${version}`] : toolsIn(`${folder}/${one.name}`);
    });
const folders = [
  'test/unit',
  ...(shared
    ? []
    : readdirSync(SETS, { withFileTypes: true })
        .filter(set => set.isDirectory())
        .flatMap(set => toolsIn(`${SETS}/${set.name}`))
        .filter(tool => existsSync(`${tool}/tests`))
        .filter(tool => !chosen || chosen.has(basename(dirname(tool))))
        .map(tool => `${tool}/tests`)
        /* and the tests of a tool that need another tool it works without (tests/with-<tool>/), which go with that one */
        .flatMap(folder => [
          folder,
          ...readdirSync(folder, { withFileTypes: true })
            .filter(one => one.isDirectory() && one.name.startsWith('with-'))
            .map(one => `${folder}/${one.name}`),
        ])),
];
const slow = file => /^\/\/ tag: real git$/m.test(readFileSync(file, 'utf8'));
const timing = file => /^\/\/ tag: timing$/m.test(readFileSync(file, 'utf8'));
const tests = folders
  .flatMap(folder => readdirSync(folder).map(f => ({ name: f.replace(/\.ts$/, ''), file: `${folder}/${f}` })))
  .filter(
    ({ name, file }) =>
      file.endsWith('.test.ts') &&
      (!only || name.includes(only)) &&
      (set === 'both' || (set === 'slow') === slow(file)) &&
      (!browserGit || name.startsWith('real-git')),
  );
const twice = tests.map(one => one.name).filter((name, at, all) => all.indexOf(name) !== at);
if (twice.length) {
  throw new Error(`Two tests are named ${twice.join(', ')}`);
}
const concurrency = Number(process.env.TEST_CONCURRENCY) || Math.min(2 * availableParallelism(), 8);
const timeout = Number(process.env.TEST_TIMEOUT) || 300_000;
rmSync(out, { recursive: true, force: true });
/* Each test is a bundle of its own with the whole of Plicea in it, and esbuild holds every bundle of one build in memory
   until all are made: all of them at once took more than the 16 GB of a runner of GitHub's, which ended the runner. So
   they are made this many at a time. */
const BUNDLED = 50;
for (let at = 0; at < tests.length; at += BUNDLED) {
  await build({
    entryPoints: Object.fromEntries(tests.slice(at, at + BUNDLED).map(one => [one.name, one.file])),
    outdir: out,
    bundle: true,
    plugins: [toolSources(), bytesFromDisk()],
    resolveExtensions: ['.ts', '.tsx', '.mjs', '.js', '.json'],
    packages: 'external',
    platform: 'node',
    format: 'esm',
    target: 'node22',
    sourcemap: 'inline',
    /* the lines of an error are read from the sources, which are here */
    sourcesContent: false,
    logLevel: 'warning',
    outExtension: { '.js': '.mjs' },
    inject: ['test/unit/tools-given.ts', ...(browserGit ? ['test/unit/browser-runner.ts'] : [])],
  });
}
/* the files of each pass, run with Node's test runner, at most `at` at once */
let run;
const pass = (files, at) =>
  new Promise(done => {
    run = spawn(
      process.execPath,
      [
        '--test',
        /* a file whose tests are over ends, though something of it is still open (a worker, a port, a watcher or a
           socket that a test which failed did not close): without it such a file kept the whole run waiting */
        '--test-force-exit',
        `--test-concurrency=${at}`,
        `--test-timeout=${timeout}`,
        '--enable-source-maps',
        ...files.map(one => `${out}/${one.name}.mjs`),
      ],
      { stdio: 'inherit' },
    );
    run.on('exit', code => {
      done(code ?? 1);
    });
  });
/* What would still hold the run, as a file whose test waits for what never comes after its timeout or a process that
   does not end, holds it without a word until CI's limit cancels it. Past TEST_HANG_MS the run says which test files
   still run (each runs in a process of its own, which names that one file), and fails. The whole run takes 15 to 20 minutes
   on a runner of GitHub's, so 20 cut off runs of which every test passed; 30 ends well before the job's own 45. */
const hang = Number(process.env.TEST_HANG_MS) || 30 * 60_000;
const processes = () => {
  try {
    return process.platform === 'win32'
      ? execFileSync(
          'powershell',
          ['-NoProfile', '-Command', 'Get-CimInstance Win32_Process -Filter "Name=\'node.exe\'" | % CommandLine'],
          { encoding: 'utf8' },
        )
      : execFileSync('ps', ['-eo', 'args'], { encoding: 'utf8' });
  } catch {
    return '';
  }
};
const watchdog = setTimeout(() => {
  const names = processes()
    .split('\n')
    /* the process of one file names it alone; the runner's own names them all */
    .map(line => [...line.matchAll(/[\w./\\-]+\.mjs/g)].map(match => match[0].replaceAll('\\', '/')))
    .filter(files => files.length === 1 && files[0].includes(`${out}/`))
    .map(([file]) => file.slice(file.lastIndexOf('/') + 1).replace(/\.mjs$/, ''));
  console.error(
    `The unit tests did not end within ${hang / 60_000} minutes; still running: ${[...new Set(names)].join(', ') || 'unknown'}.`,
  );
  run.kill('SIGKILL');
  process.exit(1);
}, hang);
const timed = tests.filter(one => timing(one.file));
const others = tests.filter(one => !timed.includes(one));
const codes = [];
if (others.length) {
  codes.push(await pass(others, concurrency));
}
if (timed.length) {
  codes.push(await pass(timed, Number(process.env.TEST_TIMING_CONCURRENCY) || 1));
}
clearTimeout(watchdog);
process.exit(codes.find(code => code !== 0) ?? 0);
