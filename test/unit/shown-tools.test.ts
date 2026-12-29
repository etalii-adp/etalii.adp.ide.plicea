/* The tools a page shows of a set whose tools are loaded when first needed (etalii.adp spec 116, part I, FR-036,
   src/core/loader/client/shown.ts): a kind's view comes the first time it is asked for, the page is told so that it draws
   again, and a version a project runs stays in place of the one Plicea comes with. */
import { present } from '../../src/core/platform/present';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { test } from 'node:test';
import '../support/page-tools';
import { ShownTools, switchToolsOff } from '../../src/core/loader/client/shown';
import type { ToolClient } from '../../src/core/client/contract/statement';
import type { Item } from '../../src/core/client/portal/ide/types';
import { REPOSITORY } from '../../src/core/platform/kind';
import { PAGE_TOOLS, PageTools } from '../../src/core/loader/client/page-tools';
import { loadKindsOf } from '../../src/core/loader/client/page-views';
import { standIn } from '../support/stand-in';

const TOOLS_SHOWN = PAGE_TOOLS.shown;
const SHOWN = TOOLS_SHOWN.shown;
const ADDING = TOOLS_SHOWN.adding;
const loadKinds = loadKindsOf(PAGE_TOOLS);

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
  /* a page has no gatherer of the tools: what it has of them is what their source says (src/core/loader/client/page-tools.ts,
     page-views.ts), from their packages on a page and from their folders here */
  assert.ok(!existsSync('src/tools/adp-users/_client'));
  assert.equal(SHOWN.has('knowledge-mind-map'), false);
  assert.ok(TOOLS_SHOWN.has('knowledge-mind-map'));
  /* the tools without a kind, which add ways to the kinds of others, come with the first tool that comes */
  assert.equal(ADDING.length, 0);
  assert.equal(await loadKinds(['knowledge-mind-map']), true);
  assert.ok(SHOWN.get('knowledge-mind-map')?.view);
  /* each adds ways, or is called by a name of its own and brings only its settings, as OSM Overpass */
  assert.ok(
    ADDING.some(tool => tool.adds?.length) && ADDING.every(tool => Boolean(tool.adds?.length || tool.named)),
    'the tools that add ways did not come',
  );
});

test('a way a tool adds only where a person added it shows, offers its menu and its run configurations on those items alone, also on a level the page draws itself, and the tool is offered to add', async () => {
  const { viewsOf } = await import('../../src/core/loader/client/page-views');
  const view = (): void => undefined;
  const tests = standIn<ToolClient>({
    adds: (['code-net-project', 'structure-group'] as const).map(kind => ({
      kind,
      way: 'tests' as const,
      view,
      added: '.NET xUnit tests',
      tool: 'adp/code-net-tests-xunit',
      menu: () => [{ label: 'Run Tests', action: () => undefined }],
      runs: (items: ReadonlyArray<{ id: string; name: string }>) =>
        items.map(item => ({ id: item.id, label: `Tests in ${item.name}`, run: () => undefined })),
    })),
  });
  const shown = new ShownTools(
    [['code-net-project', tool(['designer'])]],
    new Map([['code-net-project', () => Promise.resolve(tool(['designer']))]]),
    () => Promise.resolve([tests]),
  );
  await shown.want(['code-net-project']);
  const views = viewsOf(standIn({ shown }));
  const item = (kind: string, tools?: string[]) =>
    standIn<Item>({ id: `${kind}-${tools ? 'on' : 'off'}`, name: kind, kind, tools });
  const on = item('code-net-project', ['adp/code-net-tests-xunit']);
  const off = item('code-net-project');
  assert.deepEqual(views.showsOf('code-net-project', on), ['designer', 'tests']);
  assert.deepEqual(views.showsOf('code-net-project', off), ['designer']);
  assert.equal(views.addedOf('code-net-project', 'tests', on), view);
  assert.equal(views.addedOf('code-net-project', 'tests', off), undefined);
  assert.deepEqual(views.addableTo(off), [{ tool: 'adp/code-net-tests-xunit', label: '.NET xUnit tests' }]);
  assert.deepEqual(
    views
      .menuOf('code-net-project')(on, standIn())
      .map(entry => (entry as { label: string }).label),
    ['Run Tests'],
  );
  assert.deepEqual(views.menuOf('code-net-project')(off, standIn()), []);
  assert.deepEqual(
    present(views.runsOf('code-net-project'), "views.runsOf('code-net-project')")([on, off], standIn()).map(
      one => one.label,
    ),
    ['Tests in code-net-project'],
  );
  /* a group has no tool of its own: the page draws it, and what is added to it shows all the same */
  assert.deepEqual(views.showsOf('structure-group', item('structure-group', ['adp/code-net-tests-xunit'])), ['tests']);
  assert.deepEqual(views.showsOf('structure-group', item('structure-group')), []);
  assert.deepEqual([...views.runsAddedTo()].sort(), ['code-net-project', 'structure-group']);
});

test('a tool without a kind that the project runs none of adds nothing: no way, no tool to add, no run configurations', async () => {
  const { viewsOf } = await import('../../src/core/loader/client/page-views');
  const tests = standIn<ToolClient>({
    adds: [
      {
        kind: 'code-net-project',
        way: 'tests',
        view: () => undefined,
        added: 'Tests',
        tool: 'adp/code-net-tests-xunit',
        runs: () => [],
      },
    ],
  });
  const shown = new ShownTools(
    [['code-net-project', tool(['designer'])]],
    new Map([['code-net-project', () => Promise.resolve(tool(['designer']))]]),
    () => Promise.resolve([tests]),
  );
  shown.adderOf.set(tests, 'code-net-tests-xunit');
  await shown.want(['code-net-project']);
  const views = viewsOf(standIn({ shown }));
  const on = standIn<Item>({ id: 'on', name: 'on', kind: 'code-net-project', tools: ['adp/code-net-tests-xunit'] });
  assert.deepEqual(views.showsOf('code-net-project', on), ['designer', 'tests']);
  assert.equal(views.addedByOf('code-net-project', 'tests', on), 'code-net-tests-xunit');
  try {
    assert.equal(switchToolsOff(new Set(['code-net-tests-xunit'])), true);
    assert.deepEqual(views.showsOf('code-net-project', on), ['designer']);
    assert.deepEqual(views.addableTo(on), []);
    assert.deepEqual(views.runsAddedTo(), []);
  } finally {
    switchToolsOff(new Set());
  }
  assert.deepEqual(views.showsOf('code-net-project', on), ['designer', 'tests']);
});

test('a version of a tool without a kind that a project runs shows in place of the one Plicea comes with, and that one again once it runs no more', async () => {
  const { viewsOf } = await import('../../src/core/loader/client/page-views');
  const adds = (label: string) =>
    standIn<ToolClient>({
      adds: [
        {
          kind: 'code-net-project',
          way: 'tests',
          view: () => undefined,
          added: label,
          tool: 'adp/code-net-tests-xunit',
        },
      ],
    });
  const bundled = adds('Tests');
  const shown = new ShownTools(
    [['code-net-project', tool(['designer'])]],
    new Map([['code-net-project', () => Promise.resolve(tool(['designer']))]]),
    () => Promise.resolve([bundled]),
  );
  shown.adderOf.set(bundled, 'code-net-tests-xunit');
  await shown.want(['code-net-project']);
  const views = viewsOf(standIn({ shown }));
  const item = standIn<Item>({ id: 'off', name: 'off', kind: 'code-net-project' });
  assert.deepEqual(views.addableTo(item), [{ tool: 'adp/code-net-tests-xunit', label: 'Tests' }]);
  shown.placeAdders(new Map([['code-net-tests-xunit', adds('Tests, changed')]]));
  assert.deepEqual(views.addableTo(item), [{ tool: 'adp/code-net-tests-xunit', label: 'Tests, changed' }]);
  shown.placeAdders(new Map());
  assert.deepEqual(views.addableTo(item), [{ tool: 'adp/code-net-tests-xunit', label: 'Tests' }]);
});

test('a tool of a kind may add ways to the kinds of others: the ways alone come with the tools that add them, and its view with its kind', async () => {
  const view = (): void => undefined;
  const client: ToolClient = {
    view,
    shows: ['text', 'structure'],
    adds: [{ kind: 'code-net-project', way: 'structure', view, added: 'Structure' }],
  };
  const tools = new PageTools();
  tools.say([
    {
      tool: 'code-net-project-structure',
      kind: { name: 'code-net-project-structure' },
      adds: true,
      client: () => Promise.resolve(client),
    },
  ]);
  assert.equal(await tools.shown.want(['code-net-project-structure']), true);
  assert.equal(tools.shown.of('code-net-project-structure')?.view, view);
  assert.deepEqual(
    tools.shown.adding.map(one => [one.view, one.adds?.map(way => [way.kind, way.way, way.tool])]),
    [[undefined, [['code-net-project', 'structure', 'adp/code-net-project-structure']]]],
  );
});

test('a way a tool adds to every Git repository shows on the project and on a link a person added it to, whatever their kinds, and is offered on no other item', async () => {
  const { viewsOf } = await import('../../src/core/loader/client/page-views');
  const view = (): void => undefined;
  const history = standIn<ToolClient>({
    adds: [{ kind: REPOSITORY, way: 'history' as const, view, added: 'Git history', tool: 'adp/code-git-history' }],
  });
  const shown = new ShownTools([], new Map(), () => Promise.resolve([history]));
  /* the tools without a kind come for a project that holds nothing but its root as well */
  assert.equal(await shown.want(['solution']), true);
  const views = viewsOf(standIn({ shown }));
  const root = { id: 'root', name: 'root', kind: 'structure-solution', parent: null };
  const on = (item: object) => standIn<Item>({ ...item, tools: ['adp/code-git-history'] });
  const link = { id: 'link', name: 'link', kind: 'structure-link', parent: root, link: { project: 'other' } };
  const group = { id: 'group', name: 'group', kind: 'structure-group', parent: root };
  const offered = [{ tool: 'adp/code-git-history', label: 'Git history' }];
  assert.deepEqual(views.addableTo(root as never), offered);
  assert.deepEqual(views.addableTo(link as never), offered);
  assert.deepEqual(views.addableTo(group as never), []);
  assert.deepEqual(views.showsOf('structure-solution', root as never), []);
  assert.deepEqual(views.showsOf('structure-solution', on(root)), ['history']);
  assert.deepEqual(views.showsOf('structure-link', on(link)), ['history']);
  assert.deepEqual(views.showsOf('structure-group', on(group)), []);
  assert.equal(views.addedOf('structure-solution', 'history', on(root)), view);
});
