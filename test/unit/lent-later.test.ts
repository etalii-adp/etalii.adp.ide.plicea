/* What a page lends the code of a version of a tool (src/core/loader/loaded.ts): Preact and its own modules at once, and
   every module that only tools take (the public faces of the tools Plicea comes with, the packages of npm only they use) when a
   version's code first takes it, so that a page carries no code of a tool until it shows one. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  faceOwner,
  importsRefused,
  lendFaces,
  lendFor,
  lendLater,
  lentNow,
  unlendFacesOf,
} from '../../src/core/loader/loaded';
import { MODULES as PAGE_MODULES, MODULES_LATER as PAGE_MODULES_LATER } from 'plicea:lent/client';
import { MODULES as SERVICE_MODULES } from 'plicea:lent/service';
import { MODULES_LATER as SERVICE_MODULES_LATER } from 'plicea:lent/service-later';
import { withFormerNames } from '../../src/core/loader/formerly-lent';
import formerly from '../../src/core/loader/formerly-lent.json';

test('a module lent later is lent once code that takes it is loaded, and code that says nothing is lent all', async () => {
  let brought = 0;
  lendLater({
    'test/later-one': () => {
      brought++;
      return Promise.resolve({ one: 1 });
    },
    'test/later-two': () => {
      brought++;
      return Promise.resolve({ two: 2 });
    },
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

test('a module of CommonJS that a chunk of the pages gives under default alone is lent with its names', async () => {
  class Parser {
    readonly said = '';
  }
  const exports = { Parser, EVENTS: ['text'] };
  lendLater({ 'test/common-js': () => Promise.resolve({ default: exports }) });
  await lendFor({ 'test/common-js': ['Parser'] });
  const lent = lentNow()['test/common-js'] as Record<string, unknown>;
  assert.equal(lent.Parser, Parser);
  assert.equal(lent.default, exports);
  assert.equal(importsRefused({ 'test/common-js': ['Parser', 'EVENTS'] }, lentNow()), '');
});

test('the page lends at once nothing of a tool: no module of a tool is among what it lends at once', () => {
  const now = Object.keys(PAGE_MODULES);
  assert.ok(now.length, 'nothing is lent at once');
  assert.deepEqual(
    now.filter(one => one.startsWith('src/tools/')),
    [],
    'a module of the tools is lent at once',
  );
  /* nor later: the public faces of the user portal's tools, the tools of shared code among them, come from the packages
     of the tools that offer them (lendFaces) */
  const user = (names: readonly string[]) =>
    names.filter(one => /^src\/tools\/(adp-users|libraries|languages|external)\//.test(one));
  assert.deepEqual(user(Object.keys(PAGE_MODULES_LATER)), [], 'Plicea lends a module of a tool of the user portal');
  assert.deepEqual(user(Object.keys(SERVICE_MODULES)), []);
});

test("a tool's public face is lent by the version of that tool that runs, and taken back once another runs", async () => {
  const name = 'src/tools/adp-users/test-owner/client/public';
  let version = 'one';
  let asked = 0;
  lendFaces(face => (face === name ? (asked++, Promise.resolve({ version })) : undefined));
  assert.equal(faceOwner(name), 'test-owner');
  assert.equal(faceOwner('src/tools/adp-users/_client/page-tools'), undefined);
  assert.equal(faceOwner('src/core/client/portal/tool/kit'), undefined);
  await lendFor({ [name]: ['version'] });
  assert.deepEqual(lentNow()[name], { version: 'one' });
  /* once lent, it is not asked again */
  await lendFor({ [name]: ['version'] });
  assert.equal(asked, 1);
  /* another version of the tool runs: what is loaded from now on is lent its face */
  version = 'two';
  unlendFacesOf(new Set(['test-owner']));
  assert.equal(name in lentNow(), false);
  await lendFor({ [name]: ['version'] });
  assert.deepEqual(lentNow()[name], { version: 'two' });
  /* a face of a tool that is not here is not lent, and the code that takes it is refused with words */
  const missing = 'src/tools/adp-users/not-here/public';
  await lendFor({ [missing]: ['x'] });
  assert.match(importsRefused({ [missing]: ['x'] }, lentNow()), /not-here/);
});

test('a module is lent under the name it had before as well, and every name it had leads to one that is lent', () => {
  const kit = { kit: true };
  const now = 'src/core/client/portal/tool/kit';
  assert.deepEqual(withFormerNames({ [now]: kit, other: 1 }), {
    [now]: kit,
    'src/core/client/common/tool/kit': kit,
    other: 1,
  });
  const lent = new Set(
    [PAGE_MODULES, PAGE_MODULES_LATER, SERVICE_MODULES, SERVICE_MODULES_LATER].flatMap(modules => Object.keys(modules)),
  );
  assert.deepEqual(
    Object.values(formerly).filter(name => !lent.has(name)),
    [],
  );
});
