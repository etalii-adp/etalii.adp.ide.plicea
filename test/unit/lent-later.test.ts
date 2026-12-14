/* What a page lends the code of a version of a tool (src/tools/loaded.ts): Preact and its own modules at once, and
   every module that only tools take (their libraries, their public faces, the packages of npm only they use) when a
   version's code first takes it, so that a page carries no code of a tool until it shows one. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { lendFor, lendLater, lentNow } from '../../src/tools/loaded';

test('a module lent later is lent once code that takes it is loaded, and code that says nothing is lent all', async () => {
  let brought = 0;
  lendLater({
    'test/later-one': async () => (brought++, { one: 1 }),
    'test/later-two': async () => (brought++, { two: 2 }),
  });
  assert.equal('test/later-one' in lentNow(), false);
  await lendFor({ 'test/later-one': ['one'] });
  assert.deepEqual(lentNow()['test/later-one'], { one: 1 });
  assert.equal('test/later-two' in lentNow(), false);
  /* what is lent already is not brought again */
  await lendFor({ 'test/later-one': ['one'] });
  assert.equal(brought, 1);
  /* code that does not say what it takes is lent everything */
  await lendFor(undefined);
  assert.deepEqual(lentNow()['test/later-two'], { two: 2 });
  assert.equal(brought, 2);
});

test('the page lends at once nothing of a tool: no module of a tool is imported by its gatherer of lent modules', () => {
  const gatherer = readFileSync('src/tools/_client/tools-modules.generated.ts', 'utf8');
  const now = [...gatherer.matchAll(/^import \* as \w+ from '([^']+)';$/gm)].map(one => one[1]!);
  assert.ok(now.length, 'nothing is lent at once');
  assert.deepEqual(
    now.filter(one => one.startsWith('.') && !one.includes('/core/')),
    [],
    'a module of the tools is lent at once',
  );
  assert.ok(/MODULES_LATER = \{[^}]*import\('\.\.\/adp-users\//.test(gatherer), 'no module of a tool is lent later');
});
