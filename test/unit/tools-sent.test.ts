/* A tool the host of a collaboration sends a guest whose Plicea does not have it (src/core/loader/sent.ts, etalii.adp
   spec 102): what the host's page sends, what of it is refused before anything runs, and how its code runs. No tool is
   named here. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { PageTools } from '../../src/core/loader/client/page-tools';
import { lendModules, packageAddress } from '../../src/core/loader/loaded';
import type { ToolPackage } from '../../src/core/loader/package-said';
import { loadedOfSent, sentIn, sidesOf, type ToolSent } from '../../src/core/loader/sent';
import { toolsSent } from '../../src/core/client/portal/ide/tools/tool-sent';

/* Node runs no address of a Blob, and the text of a module itself where its address holds it */
const address = (text: string): string => `data:text/javascript;base64,${Buffer.from(text).toString('base64')}`;
const said = (tool: string, more: Partial<ToolPackage> = {}): ToolPackage => ({
  tool,
  version: '0.1.0',
  plicea: 'dev',
  client: 'client.js',
  service: 'service.js',
  ...more,
});
const sent = (tool: string, more: Partial<ToolPackage> = {}, files: Record<string, string> = {}): ToolSent => ({
  package: said(tool, more),
  files: {
    'client.js': 'export const client = {};',
    'service.js': `export const tool = { kind: { name: 'madehere', called: '${tool}' } };`,
    ...files,
  },
});

test('the page of a host sends the tool of a kind Plicea does not come with, and those it needs that Plicea lacks', async () => {
  const tools = new PageTools();
  tools.say([
    { tool: 'bundled', version: '0.0.1', kind: { name: 'bundledkind', called: 'bundled' } },
    { tool: 'bundled-library' },
  ]);
  tools.runs(
    new Map([
      ['made-here', '0.1.0'],
      ['made-library', '0.1.0'],
      ['bundled', '0.2.0'],
    ]),
    new Map([
      ['madehere', 'made-here'],
      ['bundledkind', 'bundled'],
    ]),
  );
  const range = '>=0.0.1';
  const packages: Record<string, ToolPackage> = {
    'made-here': said('made-here', {
      style: 'style.css',
      worker: 'worker.js',
      needs: ['made-library', 'bundled', 'bundled-library'].map(tool => ({ tool, range })),
    }),
    'made-library': said('made-library'),
  };
  const read = (at: string): Promise<string> => {
    for (const [tool, one] of Object.entries(packages)) {
      if (at === packageAddress(tool, one.version, 'tool.json')) {
        return Promise.resolve(JSON.stringify(one));
      }
    }
    return Promise.resolve(at);
  };
  const all = await toolsSent('madehere', read, tools);
  assert.deepEqual(
    all.map(one => [one.package.tool, Object.keys(one.files)]),
    [
      ['made-here', ['client.js', 'service.js', 'style.css']],
      ['made-library', ['client.js', 'service.js']],
    ],
  );
  assert.deepEqual(sentIn(JSON.stringify(all)), all);
  /* the guests are told the version of such a tool too */
  assert.equal(tools.versionOf('madehere'), '0.1.0');
  assert.equal(tools.versionOf('bundledkind'), '0.2.0');
  /* a tool Plicea comes with is not sent, in whichever version it runs, nor one that is not there */
  await assert.rejects(toolsSent('bundledkind', read, tools), /does not share that/);
  await assert.rejects(toolsSent('nothing', read, tools), /does not share that/);
});

test('what is no tool, or lacks a file, is refused before anything of it runs', () => {
  for (const text of ['', '{}', '[]', '[null]', '[{}]', JSON.stringify([{ package: { tool: '../x' } }])]) {
    assert.throws(() => sentIn(text), /What the host sent is no tool/, text);
  }
  assert.throws(() => sentIn(JSON.stringify([{ package: said('made-here') }])), /without its client\.js/);
  assert.throws(
    () => sentIn(JSON.stringify([sent('made-here', { client: '../client.js' })])),
    /What the host sent is no tool/,
  );
  assert.throws(
    () => sentIn(JSON.stringify(Array.from({ length: 21 }, () => sent('made-here')))),
    /What the host sent is no tool/,
  );
});

test('the code of a tool that was sent runs when it is asked for, with the files it loads beside it and what is lent', async () => {
  lendModules({ 'test/lent': { word: 'lent' } });
  const chunks = ['client-a.js', 'client-b.js'];
  const one = sent(
    'made-here',
    { chunks, imports: { client: { 'test/lent': ['word'] } } },
    {
      'client.js': `globalThis.ran = (globalThis.ran ?? 0) + 1;
        import { a } from './client-a.js'; export const said = [a, globalThis.__pliceaModules['test/lent'].word, './other.js'];`,
      'client-a.js': `import { b } from "./client-b.js"; export const a = 'a' + b;`,
      'client-b.js': `export const b = 'b';`,
    },
  );
  const ran = (): unknown => (globalThis as { ran?: number }).ran;
  const side = sidesOf<{ said: string[] }>([one], 'client', address).get('made-here');
  assert.equal(ran(), undefined);
  assert.deepEqual((await side?.())?.said, ['ab', 'lent', './other.js']);
  await side?.();
  assert.equal(ran(), 1);
  /* what this Plicea does not lend is said, and nothing runs */
  const lacks = sent('made-here', { imports: { client: { 'test/elsewhere': ['word'] } } }, { 'client.js': 'ran++' });
  await assert.rejects(
    async () => sidesOf([lacks], 'client', address).get('made-here')?.(),
    /made-here is not run: its code takes test\/elsewhere, which this Plicea does not lend/,
  );
  assert.equal(ran(), 1);
});

test('a tool that was sent is taken in as what it says it is, and as no other tool', async () => {
  const loaded = await loadedOfSent([sent('made-here')], address);
  assert.deepEqual(
    loaded.map(one => [one.shared.kind?.name, one.package.version]),
    [['madehere', '0.1.0']],
  );
  const other = sent(
    'made-here',
    {},
    { 'service.js': `export const tool = { kind: { name: 'x', called: 'bundled' } };` },
  );
  await assert.rejects(loadedOfSent([other], address), /says it is another tool/);
});
