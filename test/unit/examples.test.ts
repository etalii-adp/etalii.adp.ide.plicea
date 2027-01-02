/* Knowledge management in the New Project wizard, and its examples (etalii.adp spec 109, T036), on the program's
   service on the examples: the option that brings the nine tools of knowledge management with a document each, and the
   knowledge management example a project is made of as a copy. That a copy is its example's files under a name of
   its own is real-create.test.ts's, and that the worker's file system keeps one is worker-examples.test.ts's. */
import type { KindName } from '../../src/core/platform/shapes';
import { nth, present } from '../../src/core/platform/present';
import assert from 'node:assert/strict';
import { asText } from '../../src/core/platform/texts/as-text';
import { after, test } from 'node:test';
import type { Item, ProjectStorage, Storage } from '../../src/core/storage';
import { exampleServer, opened, refused, soon } from './support';

/* what the tests read of the documents of the tools of knowledge management, each of which has some of it */
interface Named {
  readonly id: string;
}
interface Between {
  readonly from: string;
  readonly to: string;
}
interface Cell {
  readonly property: string;
  readonly rows?: ReadonlyArray<{ readonly row: string }>;
}
interface Doc {
  readonly root: { readonly text: string; readonly children: readonly unknown[] };
  readonly variables: readonly unknown[];
  readonly links: ReadonlyArray<{ readonly from: number; readonly to: number }>;
  readonly elements: ReadonlyArray<Named & { readonly end?: unknown }>;
  readonly relations: readonly Between[];
  readonly connections: readonly Between[];
  readonly components: readonly unknown[];
  readonly needs: ReadonlyArray<readonly [component: number, needs: number]>;
  readonly trends: readonly unknown[];
  readonly triggers: readonly unknown[];
  readonly influences: ReadonlyArray<{ readonly to: number; readonly trend: number; readonly trigger: number }>;
  readonly properties: ReadonlyArray<
    Named & { readonly name: string; readonly type: string; readonly target?: string; readonly title?: boolean }
  >;
  readonly views: readonly unknown[];
  readonly rows: ReadonlyArray<Named & { readonly cells?: readonly Cell[] }>;
}

const server = await exampleServer();
after(() => server.close());
const page = async (): Promise<Storage> => (await server.storage('icons', 'wizard')).storage;
/* a document, once it has arrived */
async function read(project: ProjectStorage, item: Item): Promise<Doc | null> {
  for (let i = 0; i < 200; i++) {
    const doc = project.content.doc<Doc>(item);
    if (doc !== undefined) {
      return doc;
    }
    await soon();
  }
  throw new Error(`The document of ${item.name} did not arrive.`);
}
/* every item of a project, in the order they were made */
const items = (project: ProjectStorage): Item[] => [...project.solution.found({}, false)];
/* every item a document names as what one of its elements leads to */
const links = (doc: unknown): string[] =>
  Array.isArray(doc)
    ? doc.flatMap(links)
    : doc && typeof doc === 'object'
      ? 'views' in doc
        ? tableLinks(doc as Doc)
        : Object.entries(doc).flatMap(([key, value]) =>
            key === 'link' && typeof value === 'string' ? [value] : links(value),
          )
      : [];
/* the items a knowledge table names: the tables its relations name rows of, and the items of the project its
   relations to the project name */
const tableLinks = (doc: Doc): string[] => {
  const project = doc.properties
    .filter(property => property.type === 'relation' && property.target === 'project')
    .map(p => p.id);
  return [
    ...doc.properties.flatMap(property => (property.target && property.target !== 'project' ? [property.target] : [])),
    ...doc.rows.flatMap(row =>
      (row.cells ?? []).flatMap(cell => (project.includes(cell.property) ? (cell.rows ?? []).map(one => one.row) : [])),
    ),
  ];
};

/* the options of knowledge management, each with the kind of the item it brings and what its document holds */
const TOOLS: Array<[option: string, name: string, kind: string, holds: string]> = [
  ['km-mindmap', 'Mind map', 'knowledge-mind-map', 'root'],
  ['km-timeline', 'Timeline', 'knowledge-timeline', 'elements'],
  ['km-dependencies', 'Dependency graph', 'knowledge-dependency-graph', 'elements'],
  ['km-designer', 'Knowledge', 'knowledge-designer', 'rows'],
  ['km-hypegraph', 'Hype cycle graph', 'gartner-hype-cycle-graph', 'trends'],
  ['km-hypecycle', 'Technology radar', 'gartner-technology-radar', 'trends'],
  ['km-wardley', 'Wardley map', 'knowledge-wardley-map', 'components'],
  ['km-causalloop', 'Causal loops', 'knowledge-causal-loop', 'variables'],
  ['km-requirements', 'Requirements', 'requirements-hierarchical-designer', '## Requirements'],
  ['km-cascade', 'Failure cascade', 'knowledge-cascading-dependency-graph', 'elements'],
  ['km-orgchart', 'Organization structure', 'knowledge-org-structure', 'units'],
  ['km-tension', 'Tension graph', 'knowledge-tension-graph', 'values'],
];
/* the nine tools the knowledge management example was made with: the cascading dependency graph, the organization
   structure and the Tension graph came after it */
const EXAMPLE_TOOLS = TOOLS.filter(
  tool =>
    !['knowledge-cascading-dependency-graph', 'knowledge-org-structure', 'knowledge-tension-graph'].includes(tool[2]),
);
const copy = (name: string, exampleId: string) => ({ name, sizeId: '', optionIds: [], recipeIds: [], exampleId });

test('the wizard asks about knowledge management for every kind of solution, and each of its twelve options brings one tool with a document to start from', async () => {
  const storage = await page();
  for (const size of storage.catalogue.sizes) {
    const question = storage.catalogue.questionsFor(size.id).find(asked => asked.title === 'Knowledge management');
    assert.ok(question, `${size.label} is not asked about knowledge management`);
    assert.equal(question.step, 'technology');
    assert.deepEqual(
      question.options.map(option => option.id),
      TOOLS.map(tool => tool[0]),
    );
  }
  const optionIds = TOOLS.map(tool => tool[0]);
  const recipeIds = storage.catalogue.recipesFor('console', optionIds).map(recipe => recipe.id);
  const made = await storage.projects.create({ name: 'Thinking', sizeId: 'console', optionIds, recipeIds });
  const project = await opened(storage, made.id);
  const area = present(project.solution.root.children, 'project.solution.root.children').find(
    child => child.name === 'Knowledge management',
  );
  assert.ok(area, 'the project has no area for knowledge management');
  assert.equal(area.kind, 'structure-area');
  assert.deepEqual(
    present(area.children, 'area.children').map(child => [child.name, child.kind]),
    TOOLS.map(([, name, kind]) => [name, kind]),
  );
  for (const [, name, kind, holds] of TOOLS) {
    const item = present(
      present(area.children, 'area.children').find(child => child.name === name),
      'the one asked of area.children',
    );
    assert.ok(
      present(storage.catalogue.kind(kind as KindName), 'storage.catalogue.kinds[kind]').tool,
      `${kind} has no tool`,
    );
    const doc = await read(project, item);
    /* a document that is a text holds a heading, and every other one a list */
    const held =
      typeof doc === 'string' ? (doc as string).includes(holds) : doc && Reflect.get(doc, holds) !== undefined;
    assert.ok(held, `${name} starts with no ${holds}`);
    assert.deepEqual(links(doc), [], `${name} starts with a link to an item that is not there`);
  }
  /* a starter is about the item it is in */
  const mind = await read(project, nth(present(area.children, 'area.children'), 0));
  assert.equal(present(mind, 'mind').root.text, 'Mind map');
  assert.ok(present(mind, 'mind').root.children.length >= 3);
  /* the arrows and the edges of a starter are between elements that are there */
  const started = (kind: string): Promise<Doc | null> =>
    read(
      project,
      present(
        present(area.children, 'area.children').find(child => child.kind === kind),
        'the one asked of area.children',
      ),
    );
  const loops = await started('knowledge-causal-loop');
  for (const link of present(loops, 'loops').links) {
    assert.ok(present(loops, 'loops').variables[link.from] && present(loops, 'loops').variables[link.to]);
  }
  const graph = await started('knowledge-dependency-graph');
  const nodes = new Set(present(graph, 'graph').elements.map(node => node.id));
  for (const relation of present(graph, 'graph').relations) {
    assert.ok(nodes.has(relation.from) && nodes.has(relation.to));
  }
  const map = await started('knowledge-wardley-map');
  for (const [component, needs] of present(map, 'map').needs) {
    assert.ok(present(map, 'map').components[component] && present(map, 'map').components[needs]);
  }
  const timeline = await started('knowledge-timeline');
  assert.ok(
    present(timeline, 'timeline').elements.some(element => !element.end),
    'the timeline starts without a moment',
  );
  const elementIds = new Set(present(timeline, 'timeline').elements.map(element => element.id));
  for (const connection of present(timeline, 'timeline').connections) {
    assert.ok(elementIds.has(connection.from) && elementIds.has(connection.to));
  }
  const hype = await started('gartner-hype-cycle-graph');
  for (const influence of present(hype, 'hype').influences) {
    assert.ok(
      present(hype, 'hype').trends[influence.to] &&
        (present(hype, 'hype').trends[influence.trend] || present(hype, 'hype').triggers[influence.trigger]),
    );
  }
  /* a table starts with a title, a row for each id, views, and relations to rows that are there */
  const table = await started('knowledge-designer');
  assert.equal(nth(present(table, 'table').properties, 0).title, true);
  assert.ok(present(table, 'table').views.length >= 2);
  const rows = new Set(present(table, 'table').rows.map(row => row.id));
  assert.equal(rows.size, present(table, 'table').rows.length);
  const relation = present(table, 'table').properties.find(property => property.type === 'relation');
  const related = present(table, 'table').rows.flatMap(row =>
    (row.cells ?? []).flatMap(cell => (cell.property === relation?.id ? (cell.rows ?? []) : [])),
  );
  assert.ok(related.length);
  for (const one of related) {
    assert.ok(rows.has(one.row));
  }
});

test('the wizard offers the project that opens, the knowledge management example, the field service app, the orchestral scores and the projects of the videos to make a copy of', async () => {
  const storage = await page();
  const opens = present(
    storage.projects.list.find(project => project.name === 'Atlas Platform'),
    'the one asked of storage.projects.list',
  );
  assert.deepEqual(
    storage.catalogue.examples.map(one => [one.id, one.name]),
    [
      ['atlas', opens.name],
      ['knowledge', 'Smart Charging Strategy'],
      ['field-service', 'Field Service App'],
      ['orchestral', 'Orchestral Scores'],
      ['ai-wave', 'The AI wave'],
      ['ai-act', 'AI Act check'],
      ['one-ocean', 'One ocean'],
      ['future-generations', 'Future generations'],
      ['litter-in-deventer', 'Litter in Deventer'],
      ['shared-wheels', 'Shared wheels'],
      ['still-stuck', 'Still stuck'],
      ['everyone-is-right', 'Everyone is right'],
      ['one-substation', 'One substation'],
      ['the-red-curtain', 'The red curtain'],
      ['do-not-touch', 'Do not touch'],
      ['just-one-wall', 'Just one wall'],
      ['busy-doing-nothing', 'Busy doing nothing'],
      ['the-missing-tool', 'The missing tool'],
      ['look-again', 'Look again'],
      ['repair-cafe', 'Repair café'],
      ['turn-it-down', 'Turn it down'],
      ['where-was-it', 'Where was it'],
      ['not-the-phone', 'Not the phone'],
      ['four-years-left', 'Four years left'],
      ['who-lights-the-fuse', 'Who lights the fuse'],
      ['partner-or-parasite', 'Partner or parasite'],
      ['best-year-ever', 'Best year ever'],
      ['laugh-then-think', 'Laugh, then think'],
      ['one-small-box', 'One small box'],
      ['walls-that-talk', 'Walls that talk'],
      ['why-so-late', 'Why so late'],
      ['which-new-year', 'Which new year'],
      ['can-we-still-code', 'Can we still code'],
      ['why-still-meat', 'Why still meat'],
      ['who-is-mia', 'Who is Mia'],
      ['i-earned-this-face', 'I earned this face'],
    ],
  );
  for (const one of storage.catalogue.examples) {
    assert.ok(one.about.length > 20 && one.about.length < 100, `${one.name} says too little or too much of itself`);
    assert.ok(storage.catalogue.icons.drawings[one.icon], `${one.name} has an icon that is not drawn: ${one.icon}`);
    assert.ok(one.parts.length >= 4);
    assert.ok(one.branch);
    assert.doesNotMatch(one.summary, /\{\{/);
  }
  assert.match(nth(storage.catalogue.examples, 0).summary, /^Platform · 15 areas, \d+ items/);
  assert.equal(nth(storage.catalogue.examples, 0).branch, opens.branch);
});

test('a copy of the knowledge management example has its nine tools in four areas, each with a document, and their links tie them all together; its drawing is beside them', async () => {
  const storage = await page();
  const made = await storage.projects.create(copy('Charging Copy', 'knowledge'));
  assert.equal(made.branch, 'main');
  /* what a project is about is the example's to say: the program says nothing of a project's files */
  assert.match(nth(storage.catalogue.examples, 1).summary, /^Knowledge management · 15 items in 4 areas$/);
  const project = await opened(storage, made.id);
  const root = project.solution.root;
  assert.equal(root.name, 'Charging Copy');
  assert.deepEqual(
    present(root.children, 'root.children').map(child => [child.name, child.kind]),
    [
      ['Knowledge', 'structure-area'],
      ['Explore', 'structure-area'],
      ['Decide', 'structure-area'],
      ['Plan', 'structure-area'],
      ['Read me first', 'document-markdown'],
    ],
  );
  /* a drawing holds no link and nothing leads to it: it is an item of "Explore" beside the tools that are tied */
  const drawings = present(root.children, 'root.children')
    .flatMap(area => area.children ?? [])
    .filter(item => item.kind === 'knowledge-scribbles');
  assert.deepEqual(
    drawings.map(drawing => [drawing.name, drawing.parent?.name]),
    [['Charging day', 'Explore']],
  );
  const tools = present(root.children, 'root.children')
    .flatMap(area => area.children ?? [])
    .filter(item => item.kind !== 'knowledge-scribbles');
  assert.deepEqual([...new Set(tools.map(tool => tool.kind))].sort(), EXAMPLE_TOOLS.map(tool => tool[2]).sort());
  /* what is known is in the tables of the first area, and every other tool is there once */
  assert.deepEqual(
    present(nth(present(root.children, 'root.children'), 0).children, 'root.children[0].children').map(table => [
      table.name,
      table.kind,
    ]),
    ['Technologies', 'Stakeholders', 'Milestones', 'Risks'].map(name => [name, 'knowledge-designer']),
  );
  assert.equal(tools.length, EXAMPLE_TOOLS.length + 4);
  /* the areas show their items along the arrows between them */
  for (const area of present(root.children, 'root.children').slice(0, 4)) {
    assert.ok(present(area.flows, 'area.flows').length >= 1, `${area.name} has no arrow`);
  }
  assert.equal(present(root.flows, 'root.flows').length, 3);
  assert.equal(present(root.notes, 'root.notes').length, 1);

  const ids = new Map(items(project).map(item => [item.id, item]));
  const leads = new Map<string, Set<string>>();
  for (const tool of tools) {
    const holds = present(
      TOOLS.find(one => one[2] === tool.kind),
      'TOOLS.find(one => one[2] === tool.kind)',
    )[3];
    const doc = await read(project, tool);
    /* the requirements are a text, the file of ADP's designer, which names no item of the project: the others lead
       to it */
    if (typeof doc === 'string') {
      assert.ok((doc as string).includes(holds), `${tool.name} has no ${holds}`);
      leads.set(tool.id, new Set());
      continue;
    }
    assert.ok(doc && Reflect.get(doc, holds), `${tool.name} has no ${holds}`);
    const to = links(doc);
    assert.ok(to.length >= 1, `${tool.name} leads nowhere`);
    for (const id of to) {
      assert.ok(ids.has(id), `${tool.name} leads to ${id}, which is no item of the project`);
      assert.notEqual(id, tool.id, `${tool.name} leads to itself`);
    }
    leads.set(tool.id, new Set(to));
  }
  for (const tool of tools) {
    assert.ok(
      [...leads].some(([from, to]) => from !== tool.id && to.has(tool.id)),
      `nothing leads to ${tool.name}`,
    );
  }
  /* from any tool every other one is reached along the links, in whatever direction */
  const reached = new Set([nth(tools, 0).id]);
  for (let grew = true; grew;) {
    grew = false;
    for (const [from, to] of leads) {
      for (const id of to) {
        if (present(ids.get(id), 'ids.get(id)').kind !== 'document-markdown' && reached.has(from) !== reached.has(id)) {
          reached.add(from).add(id);
          grew = true;
        }
      }
    }
  }
  assert.equal(reached.size, tools.length);
  /* a relation of a table names rows that are there, of the table it says: its own, or that of another item; one to
     the items of the project names what the links above reach */
  let related = 0;
  for (const tool of present(nth(present(root.children, 'root.children'), 0).children, 'root.children[0].children')) {
    const table = present(await read(project, tool), '(await read(project, tool))');
    assert.ok(table.views.length >= 2, `${tool.name} has one view only`);
    for (const property of table.properties.filter(one => one.type === 'relation' && one.target !== 'project')) {
      const target = property.target ? ids.get(property.target) : tool;
      assert.equal(target?.kind, 'knowledge-designer', `${property.name} of ${tool.name} names rows of no table`);
      const there = new Set(
        present(await read(project, target), '(await read(project, target))').rows.map(row => row.id),
      );
      for (const row of table.rows) {
        for (const cell of row.cells ?? []) {
          for (const one of cell.property === property.id ? (cell.rows ?? []) : []) {
            assert.ok(there.has(one.row), `${tool.name} relates to ${one.row}, which is no row of ${target.name}`);
            related++;
          }
        }
      }
    }
  }
  assert.ok(related >= 20, `the tables relate to ${related} rows only`);
  /* the document that says how to read the project (a copy is a repository of its own, without the example's history) */
  const text = await read(project, nth(present(root.children, 'root.children'), 4));
  assert.match(asText(text), /Smart charging/i);
});

test('an example that is not there is refused in words, and a copy needs a name no project has', async () => {
  const storage = await page();
  const count = storage.projects.list.length;
  const none = await refused(storage.projects.create(copy('Nowhere', 'nowhere')));
  assert.equal(none.code, 'invalid');
  assert.equal(none.message, 'That example is not here.');
  const taken = await refused(storage.projects.create(copy('ATLAS PLATFORM', 'atlas')));
  assert.equal(taken.code, 'taken');
  assert.equal((await refused(storage.projects.create(copy('  ', 'atlas')))).code, 'invalid');
  assert.equal(storage.projects.list.length, count);
});
