/* A page has the tools of every set as their packages say (etalii.adp spec 116, part I, FR-034,
   src/tools/_client/page-packages.ts): what it knows of each before its code came is what the build's index for the
   pages says (scripts/tool-index.mjs, page.js), and that is what the tools' folders say (tools-bundled.generated.ts),
   so that a page that takes them from their packages has what one that took them from the bundle had. No tool is named
   here, so that any of them can be taken away (test/tools/removable.mjs). */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { test } from 'node:test';
import { writeToolIndex } from '../../scripts/tool-index.mjs';
import { languageOf, packagedPageTools, type PagePackageIndex } from '../../src/tools/_client/page-packages';
import { PageTools, type PageTool } from '../../src/tools/_client/page-tools';
import { BUNDLED as USER } from '../../src/tools/adp-users/_client/tools-bundled.generated';
import { BUNDLED as ADMIN } from '../../src/tools/adp-admin/_client/tools-bundled.generated';
import { BUNDLED as BASE } from '../../src/tools/base/_client/tools-bundled.generated';
import { PAGE_INDEX } from '../../src/tools/packaged';
import { faceOwner } from '../../src/tools/loaded';
import { MODULES } from '../../src/tools/_service/tools-modules.generated';
import { MODULES as PAGE_MODULES, MODULES_LATER } from '../../src/tools/_client/tools-modules.generated';
import { MODULES as SERVING } from '../../src/tools/_service/tools-serve-modules.generated';

/* the files of tools Plicea holds itself and lends as it has them, which no package offers (tool-modules.mjs,
   heldByPlicea) */
const HELD = new Set([
  ...Object.keys(MODULES),
  ...Object.keys(SERVING),
  ...Object.keys(PAGE_MODULES),
  ...Object.keys(MODULES_LATER),
]);

const PARTS = ['client', 'form', 'reads', 'collaborate', 'inside', 'linked', 'part'] as const;
/* what a page knows of a tool before its code came, and which parts it has */
const saidOf = (one: PageTool) => ({
  tool: one.tool,
  kind: one.kind ? { name: one.kind.name, called: one.kind.called } : undefined,
  unnamed: !!one.unnamed,
  language: one.language ? { ...one.language, comment: String(one.language.comment) } : undefined,
  parts: PARTS.filter(part => one[part]),
});

test('the index for the pages says of each tool what its folder says: its kind, its language and the parts it has', async () => {
  const out = await mkdtemp(join(tmpdir(), 'plicea-page-index-'));
  try {
    await writeToolIndex(resolve('.'), out, { plicea: 'test' });
    const index = (
      (await import(`data:text/javascript;base64,${readFileSync(join(out, PAGE_INDEX)).toString('base64')}`)) as {
        default: PagePackageIndex;
      }
    ).default;
    const packaged = packagedPageTools('https://plicea.test/tools/packages/', index);
    const byTool = (tools: readonly PageTool[]) =>
      tools.map(saidOf).sort((one, other) => one.tool.localeCompare(other.tool));
    /* a tool of code several tools share is said for its public faces alone, which only packages offer */
    const placed = packaged.filter(one => one.kind || PARTS.some(part => one[part]));
    assert.deepEqual(byTool(placed), byTool([...USER, ...ADMIN, ...BASE]));
    assert.ok(packaged.some(one => one.language) && packaged.some(one => one.client && !one.kind));
    /* a package takes the public face of another tool, the tools of shared code among them, from that tool's package,
       which offers it (its faces), of every set on the service's side; no tool is named here */
    const all = (
      JSON.parse(readFileSync(join(out, 'index.json'), 'utf8')) as {
        tools: readonly { readonly tool: string; readonly package: string }[];
      }
    ).tools;
    const said = all.map(one => ({
      tool: one.tool,
      json: JSON.parse(readFileSync(join(out, one.package, 'tool.json'), 'utf8')) as {
        imports?: Record<string, Record<string, readonly string[]>>;
      },
    }));
    let borrowed = 0;
    for (const { tool, json } of said)
      for (const side of ['client', 'service'] as const)
        for (const name of Object.keys(json.imports?.[side] ?? {})) {
          const owner = faceOwner(name);
          if (!owner || HELD.has(name)) continue;
          borrowed++;
          const offered = all.find(one => one.tool === owner);
          assert.ok(offered, `${tool} takes ${name} of ${owner}, which has no package`);
          const code = readFileSync(join(out, offered.package, `${side}.js`), 'utf8');
          assert.ok(code.includes(JSON.stringify(name)), `the package of ${owner} does not offer ${name}`);
        }
    assert.ok(borrowed, 'no package takes the public face of another tool');
  } finally {
    await rm(out, { recursive: true, force: true });
  }
});

test('a page says the tools of the packages, and loads the code of one the first time a part of it is needed', async () => {
  const index: PagePackageIndex = {
    tools: [
      {
        tool: 'one-tool',
        name: 'one',
        called: 'one-tool',
        package: 'one-tool@0.0.1/',
        page: {
          client: 'client.js',
          views: true,
          form: true,
          shares: true,
          unnamed: true,
          language: { endings: ['.one'], words: 'a|b', comment: { source: '^(.*?)(#.*)$', flags: 'i' } },
        },
      },
      { tool: 'adds-ways', package: 'adds-ways@0.0.1/', page: { client: 'client.js', adds: true } },
      /* a package with no code for the pages is not on the page */
      { tool: 'no-page', name: 'none', called: 'no-page', package: 'no-page@0.0.1/' },
    ],
  };
  const tools = packagedPageTools('https://plicea.test/tools/packages/', index);
  assert.deepEqual(
    tools.map(one => one.tool),
    ['one-tool', 'adds-ways'],
  );
  const [one, adds] = tools;
  assert.ok(one!.client && one!.form && one!.collaborate && !one!.reads && !one!.inside && !one!.linked);
  assert.ok(one!.language!.comment.test('x # Note'));
  assert.equal(one!.language!.comment.flags, 'i');
  assert.ok(adds!.client && !adds!.kind);

  const page = new PageTools();
  page.say(tools);
  assert.deepEqual(page.kindsOnly, [{ kind: { name: 'one', called: 'one-tool' } }]);
  assert.equal(page.unnamed, 'adp/one-tool');
  assert.deepEqual(page.sharingKinds, ['one']);
  assert.ok(page.later.has('adp/one-tool'));
  assert.equal(page.languages.length, 1);
  assert.ok(page.shown.has('one') && !page.shown.has('none'));
  /* said once */
  assert.throws(() => page.say([]));
  /* the language as the index writes it is the language a tool says */
  assert.deepEqual(languageOf({ endings: ['.x'], words: 'w', comment: { source: 'a', flags: '' } }).comment, /a/);
});
