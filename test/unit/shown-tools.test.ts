/* The tools a page shows of a set whose tools are loaded when first needed (etalii.adp spec 116, part I, FR-036,
   src/tools/_client/shown.ts): a kind's view comes the first time it is asked for, the page is told so that it draws
   again, and a version a project runs stays in place of the one Plicea comes with. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { ShownTools } from '../../src/tools/_client/shown';
import type { ToolClient } from '../../src/tools/_client/statement';
import { ADDING, loadKinds, SHOWN, TOOLS_SHOWN } from '../../src/tools/adp-users/_client/tools-client.generated';

const tool = (shows: ToolClient['shows']): ToolClient => ({ shows });

test('a kind that is not here comes when it is asked for, and the page is told', async () => {
  let release!: (one: ToolClient) => void;
  const later = tool(['diagram']);
  const tools = new ShownTools(
    [['always', tool(['text'])]],
    new Map([['later', () => new Promise(done => (release = done))]]),
  );
  let told = 0;
  tools.onArrived(() => told++);
  assert.ok(tools.of('always'));
  assert.equal(tools.of('later'), undefined);
  assert.ok(tools.has('later'));
  /* asking again while it comes loads it once */
  const coming = tools.want(['later', 'later']);
  release(later);
  assert.equal(await coming, true);
  assert.equal(tools.of('later'), later);
  assert.equal(told, 1);
  assert.equal(await tools.want(['later', 'nowhere']), false);
});

test('a version a project runs stays in place of the tool Plicea comes with, also when that one comes later', async () => {
  let release!: (one: ToolClient) => void;
  const own = tool(['canvas']);
  const tools = new ShownTools([], new Map([['kind', () => new Promise(done => (release = done))]]));
  const coming = tools.want(['kind']);
  tools.place(new Map([['kind', own]]));
  release(tool(['text']));
  await coming;
  assert.equal(tools.of('kind'), own);
  /* and the one it came with shows again once the project no longer runs another */
  tools.place(new Map());
  assert.deepEqual(tools.of('kind')?.shows, ['text']);
  /* a version that shows nothing leaves its kind without a tool, and asks for none */
  tools.place(new Map([['kind', undefined]]));
  assert.equal(tools.of('kind'), undefined);
  assert.equal(tools.has('kind'), false);
});

test('the pages have the views of the tools that can be taken away only once a kind of them is asked for', async () => {
  /* the gatherer imports the client of no such tool: what every page needs at once, a language and what a link says,
     comes from a file of its own (tools-languages.generated.ts, tools-properties.generated.ts) */
  const gatherer = readFileSync('src/tools/adp-users/_client/tools-client.generated.ts', 'utf8');
  const eager = [...gatherer.matchAll(/^import \{ tool as \w+ \} from '([^']+)';$/gm)].map(one => one[1]!);
  assert.ok(!eager.some(one => one.includes('knowledge-mind-map')), eager.join('\n'));
  assert.ok(!eager.some(one => one.includes('structure-link')), eager.join('\n'));
  /* nor a tool.ts or a language: the kinds are named by their names written out, held to the tool.ts by its type
     alone, and the languages come the first time a file is highlighted */
  assert.ok(!/^import \{ kind as /m.test(gatherer), 'the gatherer imports a tool.ts');
  const languages = readFileSync('src/tools/adp-users/_client/tools-languages.generated.ts', 'utf8');
  assert.ok(!/^import \{ language as /m.test(languages), 'the languages are imported at once');
  const from = [...languages.matchAll(/import\('([^']+)'\)/g)].map(one => one[1]!);
  assert.ok(from.length && from.every(one => one.endsWith('/client/language')), from.join('\n'));
  assert.equal(SHOWN.has('mindmap'), false);
  assert.ok(TOOLS_SHOWN.has('mindmap'));
  /* the tools without a kind, which add ways to the kinds of others, come with the first tool that comes */
  assert.equal(ADDING.length, 0);
  assert.equal(await loadKinds(['mindmap']), true);
  assert.ok(SHOWN.get('mindmap')?.view);
  assert.ok(ADDING.length && ADDING.every(tool => tool.adds?.length), 'the tools that add ways did not come');
});
