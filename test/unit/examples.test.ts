/* Knowledge management in the New Project wizard, and its examples: the option that brings the ten tools of knowledge
   management with a document each, and the projects that are made as a copy of an example. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fromBinary } from '@bufbuild/protobuf';
import { Storage, type Item, type ProjectStorage } from '../../src/storage';
import { empty } from '../../src/storage/backends/empty/seed';
import { example } from '../../src/storage/backends/_example';
import { makeWorld } from '../../src/storage/backends/common/server';
import type { World } from '../../src/storage/backends/common/server/core';
import { KeptProjectSchema } from '../../src/storage/gen/adp/storage/v1/kept_pb';
import { opened, pageOn, refused, soon } from './support';

type Json = Record<string, any>;

const page = async (world: World = makeWorld({ ...example, answerMs: 0 })): Promise<Storage> =>
  (await pageOn(world, 'icons', 'wizard')).storage;
/* a document, once it has arrived */
async function read(project: ProjectStorage, item: Item): Promise<Json | null> {
  for (let i = 0; i < 40; i++) {
    const doc = project.content.doc<Json>(item);
    if (doc !== undefined) return doc as Json | null;
    await soon();
  }
  throw new Error(`The document of ${item.name} did not arrive.`);
}
async function file(project: ProjectStorage, owner: Item, path: string): Promise<unknown> {
  for (let i = 0; i < 40; i++) {
    const text = project.content.file(owner, path);
    if (text !== undefined) return text;
    await soon();
  }
  throw new Error(`The file ${path} of ${owner.name} did not arrive.`);
}
/* every item of a project, in the order they were made */
const items = (project: ProjectStorage): Item[] => [...project.solution.found({}, false)];
const isItem = (value: unknown): value is Item =>
  !!value && typeof value === 'object' && 'kind' in value && 'parent' in value && 'id' in value;
/* something a store holds, with every item in it as its id, so two projects can be held beside each other */
const plain = (value: unknown): unknown =>
  isItem(value)
    ? { item: value.id }
    : value instanceof Map
      ? [...value].map(([key, held]) => [key, plain(held)])
      : Array.isArray(value)
        ? value.map(plain)
        : value && typeof value === 'object'
          ? Object.fromEntries(Object.entries(value).map(([key, held]) => [key, plain(held)]))
          : value;
/* an item as the stores know it, with the items around it as their ids */
const fields = (item: Item): Json => ({
  ...Object.fromEntries(
    Object.entries(item)
      .filter(([key]) => key !== 'parent' && key !== 'children')
      .map(([key, held]) => [key, plain(held)]),
  ),
  parent: item.parent?.id ?? '',
  children: (item.children ?? []).map(child => child.id),
});
/* every item a document names as what one of its elements leads to */
const links = (doc: unknown): string[] =>
  Array.isArray(doc)
    ? doc.flatMap(links)
    : doc && typeof doc === 'object'
      ? 'views' in doc
        ? tableLinks(doc as Json)
        : Object.entries(doc).flatMap(([key, value]) =>
            key === 'link' && typeof value === 'string' ? [value] : links(value),
          )
      : [];
/* the items a knowledge table names: the tables its relations name rows of, and what the links of its rows lead to */
const tableLinks = (doc: Json): string[] => {
  const linking: string[] = doc.properties.filter((property: Json) => property.type === 'link').map((p: Json) => p.id);
  return [
    ...doc.properties.flatMap((property: Json) => (property.target ? [property.target as string] : [])),
    ...doc.rows.flatMap((row: Json) =>
      (row.cells ?? []).flatMap((cell: Json) => (linking.includes(cell.property) && cell.item ? [cell.item] : [])),
    ),
  ];
};

/* the options of knowledge management, each with the kind of the item it brings and what its document holds */
const TOOLS: [option: string, name: string, kind: string, holds: string][] = [
  ['km-mindmap', 'Mind map', 'mindmap', 'root'],
  ['km-timeline', 'Timeline', 'timeline', 'elements'],
  ['km-dependencies', 'Dependency graph', 'depgraph', 'nodes'],
  ['km-designer', 'Knowledge', 'knowledgetable', 'rows'],
  ['km-knowledge', 'Knowledge base', 'knowledgebase', 'properties'],
  ['km-hypegraph', 'Hype cycle graph', 'hypegraph', 'trends'],
  ['km-hypecycle', 'Technology radar', 'hypecycle', 'trends'],
  ['km-wardley', 'Wardley map', 'wardley', 'components'],
  ['km-causalloop', 'Causal loops', 'causalloop', 'variables'],
  ['km-requirements', 'Requirements', 'requirements', 'requirements'],
];
const copy = (name: string, exampleId: string) => ({ name, sizeId: '', optionIds: [], recipeIds: [], exampleId });

test('the wizard asks about knowledge management for every kind of solution, and each of its ten options brings one tool with a document to start from', async () => {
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
  const area = project.solution.root.children!.find(child => child.name === 'Knowledge management');
  assert.ok(area, 'the project has no area for knowledge management');
  assert.equal(area.kind, 'area');
  assert.deepEqual(
    area.children!.map(child => [child.name, child.kind]),
    TOOLS.map(([, name, kind]) => [name, kind]),
  );
  for (const [, name, kind, holds] of TOOLS) {
    const item = area.children!.find(child => child.name === name)!;
    assert.ok(storage.catalogue.kinds[kind].tool, `${kind} has no tool`);
    const doc = await read(project, item);
    assert.ok(doc && doc[holds], `${name} starts with no ${holds}`);
    assert.deepEqual(links(doc), [], `${name} starts with a link to an item that is not there`);
  }
  /* a starter is about the item it is in */
  const mind = await read(project, area.children![0]);
  assert.equal(mind!.root.text, 'Mind map');
  assert.ok(mind!.root.children.length >= 3);
  /* the arrows and the edges of a starter are between elements that are there */
  const started = (kind: string): Promise<Json | null> =>
    read(
      project,
      area.children!.find(child => child.kind === kind)!,
    );
  const loops = await started('causalloop');
  for (const link of loops!.links) assert.ok(loops!.variables[link.from] && loops!.variables[link.to]);
  const graph = await started('depgraph');
  for (const [node, needs] of graph!.edges) assert.ok(graph!.nodes[node] && graph!.nodes[needs]);
  const map = await started('wardley');
  for (const [component, needs] of map!.needs) assert.ok(map!.components[component] && map!.components[needs]);
  const timeline = await started('timeline');
  assert.ok(
    timeline!.elements.some((element: Json) => !element.end),
    'the timeline starts without a moment',
  );
  for (const relation of timeline!.relations)
    assert.ok(timeline!.elements[relation.from] && timeline!.elements[relation.to]);
  const hype = await started('hypegraph');
  for (const influence of hype!.influences)
    assert.ok(hype!.trends[influence.to] && (hype!.trends[influence.trend] || hype!.triggers[influence.trigger]));
  /* a table starts with a title, a row for each id, views, and relations to rows that are there */
  const table = await started('knowledgetable');
  assert.equal(table!.properties[0].title, true);
  assert.ok(table!.views.length >= 2);
  const rows = new Set(table!.rows.map((row: Json) => row.id));
  assert.equal(rows.size, table!.rows.length);
  const relation = table!.properties.find((property: Json) => property.type === 'relation');
  const related = table!.rows.flatMap((row: Json) =>
    (row.cells ?? []).flatMap((cell: Json) => (cell.property === relation.id ? (cell.rows ?? []) : [])),
  );
  assert.ok(related.length);
  for (const one of related) assert.ok(rows.has(one.row));
});

test('the wizard offers the project that opens and the knowledge management example to make a copy of, and an empty storage offers none', async () => {
  const storage = await page();
  const opens = storage.projects.list[0];
  assert.deepEqual(
    storage.catalogue.examples.map(one => [one.id, one.name]),
    [
      ['atlas', opens.name],
      ['knowledge', 'Smart Charging Strategy'],
    ],
  );
  for (const one of storage.catalogue.examples) {
    assert.ok(one.about.length > 20 && one.about.length < 100, `${one.name} says too little or too much of itself`);
    assert.ok(storage.catalogue.icons.drawings[one.icon], `${one.name} has an icon that is not drawn: ${one.icon}`);
    assert.ok(one.parts.length >= 4);
    assert.ok(one.branch);
    assert.doesNotMatch(one.summary, /\{\{/);
  }
  assert.equal(storage.catalogue.examples[0].summary, opens.about);
  assert.equal(storage.catalogue.examples[0].branch, opens.branch);
  assert.deepEqual((await page(makeWorld(empty))).catalogue.examples, []);
});

test('a copy of the project that opens is that project under a name of its own: hierarchy, levels, documents, files, git, status and window', async () => {
  const world = makeWorld({ ...example, answerMs: 0 });
  const storage = await page(world);
  const opens = storage.projects.list[0];
  const made = await storage.projects.create(copy('Atlas Copy', 'atlas'));
  assert.equal(made.name, 'Atlas Copy');
  assert.equal(made.path, '~/git/atlas-copy');
  assert.equal(made.branch, opens.branch);
  assert.equal(made.about, opens.about);
  assert.notEqual(made.id, opens.id);
  assert.equal(storage.projects.list[0].id, made.id);

  const [first, second] = [await opened(storage, opens.id), await opened(storage, made.id)];
  assert.equal(second.solution.root.name, 'Atlas Copy');
  const [theirs, mine] = [items(first), items(second)];
  assert.ok(theirs.length > 100);
  assert.deepEqual(
    mine.map(item => fields(item)),
    theirs.map(item => (item.parent ? fields(item) : { ...fields(item), name: 'Atlas Copy' })),
  );
  /* every document, and every file beside the items */
  let documents = 0;
  let files = 0;
  for (const [i, item] of theirs.entries()) {
    const doc = await read(first, item);
    assert.deepEqual(await read(second, mine[i]), doc, `the document of ${item.name} is another`);
    assert.equal(second.content.text(mine[i]), first.content.text(item));
    if (doc) documents++;
    for (const path of item.files ?? []) {
      assert.deepEqual(await file(second, mine[i], path), await file(first, item, path), `${item.name}/${path}`);
      files++;
    }
  }
  assert.ok(documents > 40, `only ${documents} documents`);
  assert.ok(files > 10, `only ${files} files`);
  /* git, the status and the window */
  assert.ok(first.git.commits.length > 5 && first.git.changes.length > 0 && first.git.refs.length > 2);
  for (const key of ['refs', 'commits', 'people', 'changes'] as const)
    assert.deepEqual(plain(second.git[key]), plain(first.git[key]), `git ${key}`);
  assert.ok(first.status.problems.length > 0 && first.status.environments.length > 0);
  assert.deepEqual(plain(second.status.problems), plain(first.status.problems));
  assert.deepEqual(plain(second.status.environments), plain(first.status.environments));
  assert.equal(second.status.defaultRun?.id, first.status.defaultRun?.id);
  assert.ok(first.status.defaultRun);
  assert.deepEqual(plain(second.workbench.state), plain(first.workbench.state));

  /* the copy is a project of its own: what is written in it is not written in the one it was made of */
  const model = theirs.findIndex(item => item.kind === 'schema');
  const before = await read(first, theirs[model]);
  await second.content.write(mine[model], { ...before, settings: { ...before!.settings, version: '9.9.9' } });
  const other = await page(world);
  const [untouched, written] = [await opened(other, opens.id), await opened(other, made.id)];
  assert.equal((await read(written, items(written)[model]))!.settings.version, '9.9.9');
  assert.deepEqual(await read(untouched, items(untouched)[model]), before);
});

test('a copy of the knowledge management example has its ten tools in four areas, each with a document, and their links tie them all together; its drawing is beside them', async () => {
  const storage = await page();
  const made = await storage.projects.create(copy('Smart Charging Strategy', 'knowledge'));
  assert.equal(made.branch, 'main');
  assert.equal(made.about, storage.catalogue.examples[1].summary);
  assert.match(made.about, /^Knowledge management · 15 items in 4 areas$/);
  const project = await opened(storage, made.id);
  const root = project.solution.root;
  assert.equal(root.name, 'Smart Charging Strategy');
  assert.deepEqual(
    root.children!.map(child => [child.name, child.kind]),
    [
      ['Knowledge', 'area'],
      ['Explore', 'area'],
      ['Decide', 'area'],
      ['Plan', 'area'],
      ['Read me first', 'doc'],
    ],
  );
  /* a drawing holds no link and nothing leads to it: it is an item of "Explore" beside the tools that are tied */
  const drawings = root.children!.flatMap(area => area.children ?? []).filter(item => item.kind === 'scribbles');
  assert.deepEqual(
    drawings.map(drawing => [drawing.name, drawing.parent?.name]),
    [['Charging day', 'Explore']],
  );
  const tools = root.children!.flatMap(area => area.children ?? []).filter(item => item.kind !== 'scribbles');
  assert.deepEqual([...new Set(tools.map(tool => tool.kind))].sort(), TOOLS.map(tool => tool[2]).sort());
  /* what is known is in the tables of the first area, and every other tool is there once */
  assert.deepEqual(
    root.children![0].children!.map(table => [table.name, table.kind]),
    ['Technologies', 'Stakeholders', 'Milestones', 'Risks'].map(name => [name, 'knowledgetable']),
  );
  assert.equal(tools.length, TOOLS.length + 3);
  /* the areas show their items along the arrows between them */
  for (const area of root.children!.slice(0, 4)) assert.ok(area.flows!.length >= 1, `${area.name} has no arrow`);
  assert.equal(root.flows!.length, 3);
  assert.equal(root.notes!.length, 1);

  const ids = new Map(items(project).map(item => [item.id, item]));
  const leads = new Map<string, Set<string>>();
  for (const tool of tools) {
    const holds = TOOLS.find(one => one[2] === tool.kind)![3];
    const doc = await read(project, tool);
    assert.ok(doc && doc[holds], `${tool.name} has no ${holds}`);
    const to = links(doc);
    assert.ok(to.length >= 1, `${tool.name} leads nowhere`);
    for (const id of to) {
      assert.ok(ids.has(id), `${tool.name} leads to ${id}, which is no item of the project`);
      assert.notEqual(id, tool.id, `${tool.name} leads to itself`);
    }
    leads.set(tool.id, new Set(to));
  }
  for (const tool of tools)
    assert.ok(
      [...leads].some(([from, to]) => from !== tool.id && to.has(tool.id)),
      `nothing leads to ${tool.name}`,
    );
  /* from any tool every other one is reached along the links, in whatever direction */
  const reached = new Set([tools[0].id]);
  for (let grew = true; grew;) {
    grew = false;
    for (const [from, to] of leads)
      for (const id of to)
        if (ids.get(id)!.kind !== 'doc' && reached.has(from) !== reached.has(id)) {
          reached.add(from).add(id);
          grew = true;
        }
  }
  assert.equal(reached.size, tools.length);
  /* a relation of a table names rows that are there, of the table it says: its own, or that of another item */
  let related = 0;
  for (const tool of root.children![0].children!) {
    const table = (await read(project, tool))!;
    assert.ok(table.views.length >= 2, `${tool.name} has one view only`);
    for (const property of table.properties.filter((one: Json) => one.type === 'relation')) {
      const target = property.target ? ids.get(property.target as string) : tool;
      assert.equal(target?.kind, 'knowledgetable', `${property.name} of ${tool.name} names rows of no table`);
      const there = new Set((await read(project, target!))!.rows.map((row: Json) => row.id));
      for (const row of table.rows)
        for (const cell of row.cells ?? [])
          for (const one of cell.property === property.id ? (cell.rows ?? []) : []) {
            assert.ok(there.has(one.row), `${tool.name} relates to ${one.row}, which is no row of ${target!.name}`);
            related++;
          }
    }
  }
  assert.ok(related >= 20, `the tables relate to ${related} rows only`);
  /* the document that says how to read the project, and what git knows of it */
  const text = await read(project, root.children![4]);
  assert.match(text!.html, /Smart charging/i);
  assert.equal(project.git.commits.length, 6);
  assert.deepEqual(
    project.git.changes.map(change => change.item.name),
    ['Decision log'],
  );
  assert.deepEqual([...project.git.people].sort(), ['Jonas Weber', 'Priya Nair', 'Sam Rivera']);
});

test('an example that is not there is refused in words, a copy needs a name no project has, and an empty storage has no example to copy', async () => {
  const storage = await page();
  const count = storage.projects.list.length;
  const none = await refused(storage.projects.create(copy('Nowhere', 'nowhere')));
  assert.equal(none.code, 'invalid');
  assert.equal(none.message, 'That example is not here.');
  const taken = await refused(storage.projects.create(copy(storage.projects.list[0].name.toUpperCase(), 'atlas')));
  assert.equal(taken.code, 'taken');
  assert.equal((await refused(storage.projects.create(copy('  ', 'atlas')))).code, 'invalid');
  assert.equal(storage.projects.list.length, count);
  const bare = await page(makeWorld(empty));
  const listed = bare.projects.list.length;
  assert.equal((await refused(bare.projects.create(copy('Copy', 'atlas')))).code, 'invalid');
  assert.equal(bare.projects.list.length, listed);
});

test('what is kept of a copy brings it back in a world that starts again, with its documents', async () => {
  const world = makeWorld(example);
  const carried: [string, Uint8Array][] = [];
  world.made = (id, bytes) => {
    carried.push([id, bytes]);
  };
  const storage = await page(world);
  const count = storage.projects.list.length;
  const made = await storage.projects.create(copy('Charging, kept', 'knowledge'));
  assert.equal(carried.length, 1);
  const kept = fromBinary(KeptProjectSchema, carried[0][1]);
  assert.equal(kept.example, 'knowledge');
  assert.equal(kept.made?.name, 'Charging, kept');
  const hierarchy = items(await opened(storage, made.id)).map(item => `${item.id} ${item.name} ${item.kind}`);

  const next = await page(makeWorld(example, carried));
  assert.equal(next.projects.list.length, count + 1);
  assert.deepEqual(next.projects.list[0], { ...made });
  const again = await opened(next, made.id);
  assert.deepEqual(
    items(again).map(item => `${item.id} ${item.name} ${item.kind}`),
    hierarchy,
  );
  const mind = items(again).find(item => item.kind === 'mindmap')!;
  assert.equal((await read(again, mind))!.root.text, 'Smart charging');
  assert.equal(again.git.commits.length, 6);
  /* what was kept for another seed is left alone */
  const elsewhere = await page(makeWorld({ ...example, version: example.version + '-next' }, carried));
  assert.equal(elsewhere.projects.list.length, count);
});
