/* The tools a page shows of a set whose tools are loaded when first needed (etalii.adp spec 116, part I, FR-036,
   src/tools/_client/shown.ts): a kind's view comes the first time it is asked for, the page is told so that it draws
   again, and a version a project runs stays in place of the one Plicea comes with. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import '../support/page-tools';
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
  /* the gatherers a page takes in import nothing of a tool's folder: what a page has of the tools is what their source
     says (src/tools/_client/page-tools.ts), from their packages on a page and from their folders here */
  for (const file of ['tools-client', 'tools-languages', 'tools-later', 'tools-properties', 'tools-views']) {
    const gatherer = readFileSync(`src/tools/adp-users/_client/${file}.generated.ts`, 'utf8');
    const from = [...gatherer.matchAll(/(?:from |import\()'([^']+)'/g)].map(one => one[1]!);
    assert.deepEqual(
      from.filter(
        one =>
          one.startsWith('.') && !one.startsWith('../../_client/') && !one.startsWith('./') && !one.includes('/core/'),
      ),
      [],
      file,
    );
  }
  assert.equal(SHOWN.has('mindmap'), false);
  assert.ok(TOOLS_SHOWN.has('mindmap'));
  /* the tools without a kind, which add ways to the kinds of others, come with the first tool that comes */
  assert.equal(ADDING.length, 0);
  assert.equal(await loadKinds(['mindmap']), true);
  assert.ok(SHOWN.get('mindmap')?.view);
  assert.ok(ADDING.length && ADDING.every(tool => tool.adds?.length), 'the tools that add ways did not come');
});
