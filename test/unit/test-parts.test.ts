/* The one list of the tests (test/parts.mjs) names every test there is. A test script of test/e2e/ or test/safety/
   that no part names is run by nobody: thirteen were in npm test and in no part of the Build workflow for days
   (28 December 2026 to 2 January 2027), and a green merge queue said nothing of them. A script another file imports
   is a helper, and one that is run by hand says so in BY_HAND. */
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, normalize } from 'node:path';
import { test } from 'node:test';
import { BY_HAND, everyTest, PARTS, scriptsOfParts, testsOfPart } from '../parts.mjs';

const TESTS = ['test/e2e', 'test/safety'];
const slashed = (path: string): string => path.replaceAll('\\', '/');
const files = (folder: string): string[] =>
  readdirSync(folder).flatMap(name => {
    const path = join(folder, name);
    if (statSync(path).isDirectory()) {
      return name === 'out' || name === 'node_modules' ? [] : files(path);
    }
    return /\.(mjs|ts|tsx)$/.test(name) ? [path] : [];
  });

/* every script some file of the tests, the scripts or the documentation imports */
const imported = (): Set<string> => {
  const found = new Set<string>();
  for (const file of ['test', 'scripts', 'docs', '.github'].flatMap(files)) {
    for (const match of readFileSync(file, 'utf8').matchAll(/(?:from\s+|import\s*\(\s*|import\s+)'(\.[^']+\.mjs)'/g)) {
      found.add(slashed(normalize(join(dirname(file), match[1] ?? ''))));
    }
  }
  return found;
};

test('every test script is in a part of the Build workflow, or says why it is run by hand', () => {
  const named = new Set(scriptsOfParts());
  const helpers = imported();
  const lost = TESTS.flatMap(folder => readdirSync(folder).map(name => `${folder}/${name}`)).filter(
    script => script.endsWith('.mjs') && !named.has(script) && !helpers.has(script) && !(script in BY_HAND),
  );
  assert.deepEqual(lost, [], 'add each to a part of test/parts.mjs, the shortest of the pages parts');
});

test('every script the parts and the list of those run by hand name is there, and a test is in one part only', () => {
  const scripts = [...scriptsOfParts(), ...Object.keys(BY_HAND)];
  assert.deepEqual(
    scripts.filter(script => !existsSync(script)),
    [],
  );
  const counted = new Map<string, number>();
  for (const one of everyTest()) {
    const name = [one.run, ...one.args, ...Object.values(one.env)].join(' ');
    counted.set(name, (counted.get(name) ?? 0) + 1);
  }
  assert.deepEqual(
    [...counted].filter(([, times]) => times > 1).map(([name]) => name),
    [],
  );
  assert.deepEqual(
    Object.keys(BY_HAND).filter(script => scriptsOfParts().includes(script)),
    [],
  );
});

test('the walks of the Build leave the online version on a clone to the published build, and npm test runs it', () => {
  const walks = Object.keys(PARTS)
    .flatMap(testsOfPart)
    .filter(one => one.run === 'test/e2e/run.mjs');
  assert.deepEqual(
    walks.map(one => one.env.E2E_SHARD ?? one.args.join(' ')),
    ['1/4', '2/4', '3/4', '4/4', 'online clone:'],
  );
  assert.ok(walks.slice(0, 4).every(one => one.env.E2E_SKIP?.startsWith('online clone:')));
  assert.ok(everyTest().every(one => one.env.E2E_SKIP === undefined && one.env.PLICEA_PUBLISH === undefined));
});

test('the Build workflow runs the parts by their names', () => {
  const workflow = readFileSync('.github/workflows/build.yml', 'utf8');
  const parts = /\n {8}part: \[([^\]]+)\]/
    .exec(workflow)?.[1]
    ?.split(',')
    .map(name => name.trim());
  assert.deepEqual(parts, Object.keys(PARTS));
});
