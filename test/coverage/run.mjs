/* Measures which lines of Plicea the tests run: npm run coverage, or
   node test/coverage/run.mjs [--part <k>/<n>] [--only <text>] [--built]
   node test/coverage/run.mjs --merge <folder of the parts>

   It builds the pages and the program so that what runs can be told apart line by line (hooks.mjs), runs every command
   of npm test one by one, and writes to test/out/coverage/:
   - lcov.info, the lines that any test runs, which SonarQube reads (sonar.javascript.lcov.reportPaths);
   - unit.info and browser.info, the same of the unit tests and of the tests in a browser alone;
   - summary.md, how much that is, in all and by folder, with the commands that failed.
   A source no test loads counts with every line it has. Only lines are counted, no branches.

   --part runs the k-th of n parts, of which the first is the unit tests, and writes what it found as <k>.json into
   test/out/coverage/parts/; --merge makes the report of such files. --only runs the commands that hold a text, and
   --built leaves out the build, for a second run on the same sources.

   It takes much longer than the tests alone and is no check of them: it is started by hand only (the Coverage
   workflow), and a command that fails twice is named in the summary and leaves the report standing. */
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { addRan, forget, linesOf, sources } from './measured.mjs';

const OUT = 'test/out/coverage';
const RAW = resolve(OUT, 'raw');
const PARTS = `${OUT}/parts`;
const KINDS = ['unit', 'browser'];
const given = process.argv.slice(2);
const option = name => (given.includes(name) ? given[given.indexOf(name) + 1] : undefined);

/* the commands of a script of package.json, with those of the scripts it runs in their place */
const { scripts } = JSON.parse(readFileSync('package.json', 'utf8'));
const commandsOf = name =>
  scripts[name].split(' && ').flatMap(one => {
    const run = /^npm run (\S+)$/.exec(one);
    return run ? commandsOf(run[1]) : [one];
  });
/* the walks of test/e2e/run.mjs take as long as many others together, so they are run in parts of their own */
const WALKS = 'node test/e2e/run.mjs';
const SHARDS = 4;
const commands = commandsOf('test').flatMap(command => {
  const kind = /test\/(unit|merge)\//.test(command) ? 'unit' : 'browser';
  return command === WALKS
    ? Array.from({ length: SHARDS }, (_, at) => ({ kind, command, env: { E2E_SHARD: `${at + 1}/${SHARDS}` } }))
    : [{ kind, command, env: {} }];
});
const named = ({ command, env }) =>
  [...Object.entries(env).map(([name, value]) => `${name}=${value}`), command].join(' ');

const HOOKS = `--import=${pathToFileURL(resolve('test/coverage/hooks.mjs')).href}`;
const WATCHDOG = `--import=${pathToFileURL(resolve('test/watchdog.mjs')).href}`;
const run = (command, options, env = {}) =>
  spawnSync(command, {
    shell: true,
    stdio: 'inherit',
    env: { ...process.env, NODE_OPTIONS: [process.env.NODE_OPTIONS, ...options].filter(Boolean).join(' '), ...env },
  }).status;

/* runs a command, adds what ran to ran, and says whether it passed */
function measured(one, ran) {
  const started = Date.now();
  console.log(`\n=== ${named(one)}`);
  rmSync(RAW, { recursive: true, force: true });
  const passed = run(one.command, [HOOKS, WATCHDOG], { ...one.env, NODE_V8_COVERAGE: RAW }) === 0;
  const ended = Date.now();
  forget();
  for (const file of existsSync(RAW) ? readdirSync(RAW) : []) {
    let said;
    try {
      said = JSON.parse(readFileSync(join(RAW, file), 'utf8'));
    } catch {
      /* a process that was ended while it wrote left half a file */
      console.log(`${file} is not whole and is left out`);
      continue;
    }
    addRan(ran, said);
  }
  const seconds = time => Math.round(time / 1000);
  console.log(
    `=== ${passed ? 'passed' : 'FAILED'} in ${seconds(ended - started)} s, read in ${seconds(Date.now() - ended)} s`,
  );
  return passed;
}

function measure(chosen) {
  const ran = { unit: new Map(), browser: new Map() };
  const failed = [];
  if (!given.includes('--built') && run('npm run build', [HOOKS]) !== 0) {
    throw new Error('The build failed');
  }
  /* A page that is measured answers later than one that is not, which a test that waits for a set time does not always
     allow: a command that fails is run once more, and what ran in either run counts. */
  for (const one of chosen) {
    if (!measured(one, ran[one.kind]) && !measured(one, ran[one.kind])) {
      failed.push(named(one));
    }
  }
  rmSync(RAW, { recursive: true, force: true });
  return { ran, failed };
}

/* what a part found, as it is kept, and what several found together */
const kept = ({ ran, failed }) => ({
  failed,
  ran: Object.fromEntries(
    KINDS.map(kind => [
      kind,
      Object.fromEntries([...ran[kind]].map(([file, lines]) => [file, Object.fromEntries(lines)])),
    ]),
  ),
});
const together = found => {
  const all = {};
  for (const one of found) {
    for (const [file, lines] of Object.entries(one)) {
      all[file] ??= {};
      for (const [line, count] of Object.entries(lines)) {
        all[file][line] = Math.max(all[file][line] ?? 0, count);
      }
    }
  }
  return all;
};

/* the folder a file is counted in: at most two levels below src/ */
const folderOf = file => file.split('/').slice(0, -1).slice(0, 3).join('/');

function report(parts) {
  const measured = sources().map(file => ({ file, lines: linesOf(file) }));
  const ran = Object.fromEntries(KINDS.map(kind => [kind, together(parts.map(one => one.ran[kind]))]));
  const views = { lcov: together(Object.values(ran)), ...ran };
  const folders = new Map();
  for (const [name, of] of Object.entries(views)) {
    let text = '';
    for (const { file, lines } of measured) {
      if (!lines.length) {
        continue;
      }
      const hit = lines.filter(line => of[file]?.[line]).length;
      text += `SF:${file}\n${lines.map(line => `DA:${line},${of[file]?.[line] ?? 0}\n`).join('')}LF:${lines.length}\nLH:${hit}\nend_of_record\n`;
      for (const folder of ['All', folderOf(file)]) {
        const row = folders.get(folder) ?? folders.set(folder, { lines: 0, lcov: 0, unit: 0, browser: 0 }).get(folder);
        row[name] += hit;
        if (name === 'lcov') {
          row.lines += lines.length;
        }
      }
    }
    writeFileSync(`${OUT}/${name}.info`, text);
  }
  const share = (hit, lines) => `${((100 * hit) / lines).toFixed(1)}%`;
  const failed = parts.flatMap(one => one.failed);
  const summary = [
    '# Lines the tests of Plicea run',
    '',
    '| Folder | Lines | Any test | Unit tests | Browser tests |',
    '| --- | ---: | ---: | ---: | ---: |',
    ...[...folders].map(
      ([folder, row]) =>
        `| ${folder} | ${row.lines} | ${share(row.lcov, row.lines)} | ${share(row.unit, row.lines)} | ${share(row.browser, row.lines)} |`,
    ),
    '',
    failed.length
      ? `These commands failed twice, so what they run after the failure is not counted:\n\n${failed.map(one => `- \`${one}\``).join('\n')}`
      : 'Every command passed.',
    '',
  ].join('\n');
  writeFileSync(`${OUT}/summary.md`, summary);
  console.log(`\n${summary}`);
  if (!folders.get('All')?.lcov) {
    throw new Error('No line ran: nothing was measured');
  }
}

const merge = option('--merge');
if (merge) {
  mkdirSync(OUT, { recursive: true });
  const parts = readdirSync(merge, { recursive: true }).filter(one => one.endsWith('.json'));
  report(parts.map(one => JSON.parse(readFileSync(join(merge, one), 'utf8'))));
} else {
  const [part, of] = (option('--part') ?? '').split('/').map(Number);
  const only = option('--only');
  const browser = commands.filter(one => one.kind === 'browser');
  const chosen = (
    !part
      ? commands
      : part === 1
        ? commands.filter(one => one.kind === 'unit')
        : browser.filter((_, at) => at % (of - 1) === part - 2)
  ).filter(one => !only || named(one).includes(only));
  if (!chosen.length) {
    throw new Error('No command to run');
  }
  rmSync(OUT, { recursive: true, force: true });
  mkdirSync(PARTS, { recursive: true });
  const found = kept(measure(chosen));
  if (part) {
    writeFileSync(`${PARTS}/${part}.json`, JSON.stringify(found));
  } else {
    report([found]);
  }
}
