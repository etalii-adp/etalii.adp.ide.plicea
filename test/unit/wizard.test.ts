/* The New Project wizard: what it asks, that its sizes, questions and recipes fit each other and the catalogue, and the
   project that is made of the answers. */
import { nth, present } from '../../src/core/platform/present';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { after, test } from 'node:test';
import type { Item, ProjectStorage, RecipeElementInfo, Storage } from '../../src/core/storage';
import {
  areas as areasOf,
  fields as fieldsOf,
  questions as questionsOf,
  recipes as recipesOf,
  sizes as sizesOf,
  tools as toolsOf,
} from '../../src/core/service/catalogue/wizard';
import { exampleServer, opened, refused, soon } from './support';
import { toolDiscoveries, userTools } from '../../src/core/loader/set';
import { fieldOf, PURPOSES, SOFTWARE, type Purpose } from '../../src/core/platform/kind/wizard';

const AREAS = areasOf();
const QUESTIONS = questionsOf();
const RECIPES = recipesOf();
const SIZES = sizesOf();
const FIELDS = fieldsOf();
const TOOLS = toolsOf();

/* the program's service on the examples: one of its own for a test */
type Server = Awaited<ReturnType<typeof exampleServer>>;
const servers: Server[] = [];
after(async () => {
  for (const server of servers) {
    await server.close();
  }
});
/* a page of a service, with the wizard read; told counts what the page as a whole was told, listed what the list of
   projects was */
async function page(
  given?: Server,
): Promise<{ storage: Storage; told: () => number; listed: () => number; server: Server }> {
  const server = given ?? (await exampleServer());
  if (!given) {
    servers.push(server);
  }
  const { storage, told } = await server.storage('icons', 'wizard');
  let listed = 0;
  storage.projects.onChange(() => {
    listed++;
  });
  return { storage, told, listed: () => listed, server };
}
/* what the program tells by itself, of git, arrives a moment after the call that caused it */
async function until(holds: () => boolean, what: string): Promise<void> {
  for (let tries = 0; tries < 400 && !holds(); tries++) {
    await soon();
  }
  assert.ok(holds(), what);
}
const names = (x: Item): string[] => (x.children ?? []).map(k => k.name);
const child = (x: Item, name: string): Item => {
  const found = (x.children ?? []).find(k => k.name === name);
  if (!found) {
    throw new Error(`${x.name} holds no ${name}: ${names(x).join(', ')}`);
  }
  return found;
};
/* a document, once it has arrived */
async function read<T>(project: ProjectStorage, x: Item): Promise<T | null> {
  for (let i = 0; i < 400; i++) {
    const d = project.content.doc<T>(x);
    if (d !== undefined) {
      return d as T | null;
    }
    await soon();
  }
  throw new Error('The document did not arrive.');
}
/* the icons every page has, by the names in the module that draws them; it draws on a page, so it cannot be loaded
   here */
const builtIn = new Set(
  [...readFileSync('src/tools/ide/ide-symbols/0.0.1/client/icons.ts', 'utf8').matchAll(/^\s*'?([\w-]+)'?:/gm)].map(
    m => m[1],
  ),
);
/* an icon is drawn when the catalogue brings its drawing, or every page has it */
const drawn = (storage: Storage, icon: string): boolean =>
  !!storage.catalogue.icons.drawings[icon] || builtIn.has(icon);
/* a web application as the wizard suggests it */
const web = { sizeId: 'web', optionIds: ['typescript', 'react', 'postgres', 'paas', 'tests', 'cicd', 'docs'] };
const all = (storage: Storage, answers: { sizeId: string; optionIds: string[] }): string[] =>
  storage.catalogue.recipesFor(answers.sizeId, answers.optionIds).map(r => r.id);

test('the sizes go from a console application up to a solution on a platform, and each suggests what it is asked about', async () => {
  const { storage } = await page();
  const { catalogue } = storage;
  assert.deepEqual(
    catalogue.sizes.map(s => s.id),
    ['console', 'web', 'mobile', 'service', 'distributed', 'platform'],
  );
  assert.deepEqual(
    catalogue.sizes.map(s => s.scale),
    [1, 2, 3, 4, 5, 6],
  );
  for (const s of catalogue.sizes) {
    assert.ok(s.label && s.about && s.parts.length > 1, s.id);
    assert.ok(drawn(storage, s.icon), `${s.id} has an icon that is drawn`);
    const asked = catalogue.questionsFor(s.id);
    const options = new Set(asked.flatMap(q => q.options.map(o => o.id)));
    assert.ok(asked.some(q => q.step === 'technology') && asked.some(q => q.step === 'delivery'), s.id);
    for (const id of s.suggests) {
      assert.ok(options.has(id), `${s.id} suggests ${id}, which it is not asked about`);
    }
    assert.ok(catalogue.recipesFor(s.id, s.suggests).length >= 3, `${s.id} starts with recipes`);
  }
  /* a larger solution is asked more, and offered more */
  assert.ok(catalogue.questionsFor('console').length < catalogue.questionsFor('platform').length);
  assert.ok(
    !catalogue.questionsFor('console').some(q => q.id === 'web') &&
      catalogue.questionsFor('web').some(q => q.id === 'web'),
  );
  assert.ok(
    catalogue.recipesFor('console', nth(catalogue.sizes, 0).suggests).length <
      catalogue.recipesFor('platform', nth(catalogue.sizes, 5).suggests).length,
  );
  assert.deepEqual(
    catalogue.questionsFor('no-such-size').map(q => q.id),
    QUESTIONS.filter(q => !q.sizes?.length).map(q => q.id),
  );
});

test('every option brings a recipe, and every recipe is made of what the catalogue knows and its level takes', async () => {
  const { storage } = await page();
  const { catalogue } = storage;
  const asked = QUESTIONS.flatMap(q => present(q.options, 'q.options').map(o => present(o.id, 'o.id')));
  /* what can be chosen: the options of the questions, and the option of each tool (etalii.adp spec 127) */
  const optionIds = [...new Set([...asked, ...TOOLS.map(tool => present(tool.option, 'tool.option'))])];
  const ids = new Set<string>();
  assert.equal(new Set(asked).size, asked.length, 'no option is there twice');
  for (const q of QUESTIONS) {
    for (const o of present(q.options, 'q.options')) {
      const sizes = q.sizes?.length ? q.sizes : SIZES.map(s => present(s.id, 's.id'));
      for (const size of sizes) {
        assert.ok(
          RECIPES.some(r => (!r.sizes?.length || r.sizes.includes(size)) && r.needs?.includes(present(o.id, 'o.id'))),
          `${o.id} brings nothing for ${size}`,
        );
      }
    }
  }
  for (const r of RECIPES) {
    assert.ok(!ids.has(present(r.id, 'r.id')), `${r.id} is there twice`);
    ids.add(present(r.id, 'r.id'));
    assert.ok(r.name && r.about && present(r.elements, 'r.elements').length, r.id);
    for (const need of r.needs ?? []) {
      assert.ok(optionIds.includes(need), `${r.id} needs ${need}, which nobody can choose`);
    }
    for (const size of r.sizes ?? []) {
      assert.ok(
        SIZES.some(s => s.id === size),
        `${r.id} is for ${size}`,
      );
      /* what it needs can be chosen for that size */
      for (const need of r.needs ?? []) {
        const q = present(
          QUESTIONS.find(x => present(x.options, 'x.options').some(o => o.id === need)),
          'the one asked of QUESTIONS',
        );
        assert.ok(!q.sizes?.length || q.sizes.includes(size), `${r.id} needs ${need}, which ${size} is not asked`);
      }
    }
    const area = AREAS.find(a => a.name === r.area);
    assert.ok(area, `${r.id} goes in ${r.area}`);
    for (const e of present(r.elements, 'r.elements')) {
      assert.ok(
        present(area.accepts, 'area.accepts').includes(present(e.kind, 'e.kind')),
        `${r.area} does not take the ${e.kind} of ${r.id}`,
      );
    }
  }
  for (const a of AREAS) {
    assert.ok(drawn(storage, present(a.icon, 'a.icon')) && RECIPES.some(r => r.area === a.name), a.name);
  }
  /* as a page reads them: every element is of a kind the catalogue knows, with an icon that is drawn, in a level that
     takes it */
  const wizard = SIZES.flatMap(s => catalogue.recipesFor(present(s.id, 's.id'), optionIds));
  assert.equal(new Set(wizard.map(r => r.id)).size, RECIPES.length, 'every recipe is offered for some size');
  const raw = new Map(RECIPES.map(r => [present(r.id, 'r.id'), r]));
  const fits = (e: RecipeElementInfo, accepts: readonly string[] | undefined, of: string): void => {
    const kind = catalogue.kinds[e.kind];
    assert.ok(kind, `${of}: ${e.kind} is no kind`);
    assert.ok(drawn(storage, e.icon || kind.icon), `${of}: no icon ${e.icon || kind.icon}`);
    if (accepts) {
      assert.ok(accepts.includes(e.kind), `${of}: ${e.name} is a ${e.kind} where only ${accepts.join(', ')} go`);
    }
  };
  type Raw = NonNullable<(typeof RECIPES)[number]['elements']>[number];
  const walk = (e: RecipeElementInfo, was: Raw, of: string): void => {
    const takes = was.accepts?.length ? was.accepts : (catalogue.takes[e.kind] ?? []);
    assert.equal(e.children.length, was.children?.length ?? 0);
    e.children.forEach((c, i) => {
      fits(c, takes, `${of} › ${e.name}`);
      walk(c, nth(present(was.children, 'was.children'), i), `${of} › ${e.name}`);
    });
  };
  for (const r of wizard) {
    assert.equal(r.count, JSON.stringify(r.elements).split('"name"').length - 1, `${r.id} counts its elements`);
    r.elements.forEach((e, i) => {
      fits(e, undefined, r.id);
      walk(e, nth(present(present(raw.get(r.id), 'raw.get(r.id)').elements, 'raw.get(r.id).elements'), i), r.id);
    });
  }
});

test('the recipes that are kept become the hierarchy, a group two recipes share is made once, and the project opens with its brief', async () => {
  const { storage } = await page();
  const before = storage.projects.list.length;
  const recipeIds = all(storage, web);
  assert.ok(recipeIds.includes('quality-tests') && recipeIds.includes('quality-e2e'));
  const made = await storage.projects.create({ name: '  Harbour   Logistics ', ...web, recipeIds });
  assert.equal(made.name, 'Harbour Logistics');
  assert.equal(made.id.length, 25);
  assert.equal(made.initials, 'HL');
  assert.match(made.path, /\/harbour-logistics$/);
  assert.equal(made.branch, 'main');
  assert.equal(storage.projects.list.length, before + 1);
  assert.equal(nth(storage.projects.list, 0).id, made.id, 'it is the first of the list');
  assert.equal(storage.projects.lastOpenedId, made.id);

  const project = await opened(storage, made.id);
  const root = project.solution.root;
  assert.equal(root.name, 'Harbour Logistics');
  assert.equal(root.kind, 'structure-solution');
  /* the areas come in the order the wizard lists them, and only the ones something was put in */
  assert.deepEqual(names(root), [
    'Services',
    'Web',
    'Data',
    'Platform',
    'Delivery',
    'Quality',
    'Documentation',
    'Project brief',
  ]);
  assert.ok(
    present(root.children, 'root.children')
      .slice(0, -1)
      .every(a => a.kind === 'structure-area' && present(a.children, 'a.children').length > 0),
  );
  /* both recipes of tests put theirs in the one group */
  const tests = child(child(root, 'Quality'), 'Tests');
  assert.equal(
    present(child(root, 'Quality').children, "child(root, 'Quality').children").filter(k => k.name === 'Tests').length,
    1,
  );
  const wizardTests = storage.catalogue
    .recipesFor(web.sizeId, web.optionIds)
    .filter(r => r.id.startsWith('quality-'))
    .flatMap(r => r.elements.filter(e => e.name === 'Tests').flatMap(e => e.children.map(c => c.name)));
  assert.ok(wizardTests.length >= 2);
  assert.deepEqual(names(tests), wizardTests);
  /* a file of a made project says the kind of its item by what the kind is called */
  const fileOf = async (x: Item): Promise<string> => {
    for (let i = 0; i < 20; i++) {
      const f = project.content.file(x, '.adp');
      if (f) {
        return f.text;
      }
      await soon();
    }
    throw new Error('The file did not arrive.');
  };
  assert.match(await fileOf(root), /^kind: adp\/structure-solution@0\.0\.1$/m);
  assert.match(await fileOf(child(root, 'Quality')), /^kind: adp\/structure-area@0\.0\.1$/m);
  /* what was counted is what was made */
  const items = [...project.solution.all()].filter(
    x => x.parent && x.kind !== 'structure-area' && x.name !== 'Project brief',
  ).length;
  assert.equal(
    items,
    storage.catalogue.recipesFor(web.sizeId, web.optionIds).reduce((n, r) => n + r.count, 0) - 1,
    'but the group that was shared, which is there once',
  );
  for (const x of project.solution.all()) {
    assert.equal(x.id.length, 25);
  }
  assert.equal(new Set([...project.solution.all()].map(x => x.id)).size, [...project.solution.all()].length);

  /* the brief says what the wizard was told */
  const brief = child(root, 'Project brief');
  const text = present(await read<string>(project, brief), '(await read<string>(project, brief))');
  assert.match(text, /^# Harbour Logistics\n\nHarbour Logistics was started as a web application\./);
  assert.match(text, /^- \*\*Web front end\*\*: React$/m);
  assert.match(text, /^- \*\*Languages and runtimes\*\*: TypeScript on Node\.js$/m);
  assert.match(text, /^- \*\*React web client\*\*, in Web\. /m);
  /* the project is a repository of its own on main, with nothing to fix and nothing to take back */
  assert.equal(project.status.problems.length, 0);
  assert.equal(project.history.undoLabel, '');
  assert.equal(project.agent.conversations.length, 0, 'nobody spoke with the agent about it yet');
});

test('a made project is composed further as any other, and Undo leaves it what it is', async () => {
  const { storage } = await page();
  const made = await storage.projects.create({
    name: 'Ledger',
    sizeId: 'console',
    optionIds: ['csharp'],
    recipeIds: ['console-csharp'],
  });
  const project = await opened(storage, made.id);
  const root = project.solution.root;
  assert.deepEqual(names(root), ['Applications', 'Project brief']);
  const app = nth(present(child(root, 'Applications').children, "child(root, 'Applications').children"), 0);
  assert.equal(app.kind, 'code-dotnet-solution');
  /* the area takes more of what the recipe put there, and the root takes another area */
  const second = await project.solution.add(child(root, 'Applications'), 'code-dotnet-project');
  assert.equal(second.item.parent, child(root, 'Applications'));
  const area = await project.solution.add(root, 'structure-area');
  assert.equal(area.item.parent, root);
  await project.solution.rename(app, 'Ledger tool');
  await project.history.undo();
  await project.history.undo();
  await project.history.undo();
  await until(() => names(root).length === 2, 'the area was not taken back');
  assert.deepEqual(names(root), ['Applications', 'Project brief']);
  await project.history.redo();
  assert.equal(nth(storage.projects.list, 0).name, 'Ledger');
  /* the agent answers about it from what is there */
  const id = await project.agent.ask('What is in this project?');
  await until(
    () => (project.agent.messages(id)?.at(-1)?.text ?? '').includes('Ledger'),
    'the agent did not answer about the project',
  );
});

test('only what is offered for the answers is made, and no recipe gives a hierarchy with only the brief', async () => {
  const { storage } = await page();
  /* a recipe for another size, one whose option was not chosen, and one that does not exist */
  const made = await storage.projects.create({
    name: 'Small',
    sizeId: 'console',
    optionIds: ['python'],
    recipeIds: ['console-python', 'console-csharp', 'web-react', 'no-such-recipe'],
  });
  const project = await opened(storage, made.id);
  assert.deepEqual(names(project.solution.root), ['Applications', 'Project brief']);
  assert.equal(
    nth(present(child(project.solution.root, 'Applications').children, 'its children'), 0).kind,
    'code-python-solution',
  );

  const bare = await storage.projects.create({ name: 'Bare', sizeId: 'service', optionIds: [], recipeIds: [] });
  const none = await opened(storage, bare.id);
  assert.deepEqual(names(none.solution.root), ['Project brief']);
  assert.match(
    present(
      await read<string>(none, nth(present(none.solution.root.children, 'none.solution.root.children'), 0)),
      'the value',
    ),
    /No recipe was chosen, so the hierarchy starts empty\./,
  );
  const first = await none.solution.add(none.solution.root, 'structure-area');
  assert.equal(first.item.parent, none.solution.root);
  /* the two were made after each other: their badges differ, and both are listed before the ones that were there */
  assert.notEqual(made.colour, bare.colour);
  assert.deepEqual(
    storage.projects.list.slice(0, 2).map(p => p.name),
    ['Bare', 'Small'],
  );
});

test('a project without a name, with a name that is taken or cannot be a folder, or of no kind is refused in words', async () => {
  const { storage } = await page();
  const count = storage.projects.list.length;
  const taken = nth(storage.projects.list, 0).name;
  const ask = (name: string, sizeId = 'web') =>
    refused(storage.projects.create({ name, sizeId, optionIds: [], recipeIds: [] }));
  assert.deepEqual([(await ask('   ')).code, (await ask('   ')).message], ['invalid', 'A project needs a name.']);
  assert.equal((await ask('a/b')).message, 'A name cannot contain \\ / : * ? " < > |');
  assert.deepEqual(
    [(await ask(taken.toUpperCase())).code, (await ask(taken.toUpperCase())).message],
    ['taken', `There is already a project called "${taken.toUpperCase()}".`],
  );
  assert.equal((await ask('Fine', 'no-such-size')).message, 'Choose what kind of solution it is.');
  assert.equal(storage.projects.list.length, count);
  await storage.projects.create({ name: 'Fine', sizeId: 'web', optionIds: [], recipeIds: [] });
  assert.equal((await ask('fine')).code, 'taken', 'the name of a project that was made is taken as well');
});

test('the wizard is handed every field and tool as the tools say them: none without what it is found by, none of a library, each kept by an option that brings one item (etalii.adp spec 127)', async () => {
  const said = toolDiscoveries();
  const kinds = userTools().kinds;
  /* every kind whose tool says what it is for, of a purpose that is a field, is a tool of the wizard, and no other */
  const expected = kinds
    .filter(
      kind =>
        Object.hasOwn(said, kind.name) &&
        fieldOf(present(said[kind.name], 'said[kind.called]').purpose) &&
        kind.stored !== '@',
    )
    .map(kind => kind.name);
  assert.deepEqual(TOOLS.map(tool => tool.id).sort(), [...new Set(expected)].sort());
  assert.ok(TOOLS.length > 60, `${TOOLS.length} tools are few`);
  for (const tool of TOOLS) {
    const discovery = present(said[present(tool.id, 'tool.id')], "said[present(tool.id, 'tool.id')]");
    assert.notEqual(discovery.purpose, 'parts', `${tool.id} is a library`);
    assert.notEqual(discovery.purpose, 'together', `${tool.id} is no field's`);
    assert.equal(tool.field, fieldOf(discovery.purpose));
    assert.equal(tool.about, discovery.about);
    assert.deepEqual(tool.keywords, [...discovery.keywords]);
    assert.equal(tool.here, true, 'every tool runs where the tests do');
    /* its option brings its recipe, which holds one item of its kind */
    const recipe = RECIPES.find(one => one.id === tool.recipe);
    assert.ok(recipe, `${tool.id} has no recipe ${tool.recipe}`);
    assert.deepEqual(recipe.needs, [tool.option]);
    assert.deepEqual(recipe.sizes ?? [], []);
    assert.deepEqual(
      present(recipe.elements, 'recipe.elements').map(element => element.kind),
      [tool.kind],
    );
    assert.ok(
      AREAS.some(area => area.name === recipe.area),
      `${recipe.area} is no area`,
    );
  }
  /* a tool to think with keeps the option and the recipe it had, and has no second */
  const offered = TOOLS.filter(tool => present(tool.option, 'tool.option').startsWith('km-'));
  assert.equal(offered.length, userTools().offered.length);
  for (const tool of offered) {
    assert.equal(tool.recipe, present(tool.option, 'tool.option').replace(/^km-/, 'knowledge-'));
    assert.ok(!RECIPES.some(recipe => recipe.id === `tool-${tool.id}`));
  }
  /* the fields are the purposes that are fields, in their order, each with its tools; software is one of them */
  const order = [...new Set(Object.keys(PURPOSES).flatMap(purpose => fieldOf(purpose as Purpose) ?? []))];
  assert.deepEqual(
    FIELDS.map(field => field.id),
    order.filter(id => TOOLS.some(tool => tool.field === id)),
  );
  assert.deepEqual(
    FIELDS.filter(field => field.software).map(field => field.id),
    [SOFTWARE],
  );
  for (const field of FIELDS) {
    assert.deepEqual(
      field.tools,
      TOOLS.filter(tool => tool.field === field.id).map(tool => tool.id),
    );
    const usual = TOOLS.filter(tool => tool.field === field.id && tool.usual);
    if (!field.software) {
      assert.ok(usual.length >= 1 && usual.length <= 4, `${field.id} has ${usual.length} usual tools`);
    }
  }
  assert.ok(SIZES.every(size => size.field === SOFTWARE));
  assert.ok(QUESTIONS.every(question => question.fields?.join() === SOFTWARE));
  const { storage } = await page();
  assert.deepEqual(
    storage.catalogue.fields.map(field => field.id),
    FIELDS.map(field => field.id),
  );
  assert.equal(storage.catalogue.tools.length, TOOLS.length);
  assert.ok(storage.catalogue.examples.every(example => FIELDS.some(field => field.id === example.field)));
});

test('a project that is no software is made of the tools that were kept, each as New makes it, and one of nothing is refused (etalii.adp spec 127)', async () => {
  const { storage } = await page();
  /* one tool of each of three fields that are no software, the last a field's own area's first */
  const others = FIELDS.filter(field => !field.software).slice(0, 3);
  const kept = others.map(field =>
    present(
      TOOLS.find(tool => tool.field === field.id && present(tool.option, 'tool.option').startsWith('tool-')),
      'the one asked of TOOLS',
    ),
  );
  /* each in the area its tool says, or in one called as its field */
  const areaOf = (tool: (typeof TOOLS)[number]): string =>
    present(
      present(
        RECIPES.find(recipe => recipe.id === tool.recipe),
        'the one asked of RECIPES',
      ).area,
      'its area',
    );
  const areasMade = AREAS.map(area => present(area.name, 'area.name')).filter(name =>
    kept.some(tool => areaOf(tool) === name),
  );
  const made = await storage.projects.create({
    name: 'Quartet',
    sizeId: '',
    optionIds: kept.map(tool => present(tool.option, 'tool.option')),
    recipeIds: [...kept.map(tool => present(tool.recipe, 'tool.recipe')), 'console-csharp'],
  });
  const project = await opened(storage, made.id);
  assert.deepEqual(names(project.solution.root), [...areasMade, 'Project brief']);
  assert.ok(areasMade.length >= 1);
  const area = child(project.solution.root, areaOf(nth(kept, 0)));
  const first = nth(present(area.children, 'area.children'), 0);
  assert.equal(first.kind, nth(kept, 0).kind);
  /* it starts with what New starts an item of its kind with */
  const fresh = await project.solution.add(area, present(nth(kept, 0).kind, 'kept[0].kind'));
  assert.equal(typeof (await read<unknown>(project, first)), typeof (await read<unknown>(project, fresh.item)));
  assert.ok(
    present(await read<string>(project, child(project.solution.root, 'Project brief')), 'the value').includes(
      `Quartet was started as a project for ${others.map(field => present(field.label, 'field.label').toLowerCase()).join(', ')}.`,
    ),
  );
  const ask = (optionIds: string[]) =>
    refused(storage.projects.create({ name: 'Nothing', sizeId: '', optionIds, recipeIds: [] }));
  assert.equal((await ask([])).message, 'Choose what the project is for.');
});

test('an empty project is the solution alone, takes a first area, and is refused beside a kind, a choice, a recipe or an example (etalii.adp spec 125)', async () => {
  const { storage } = await page();
  const none = { sizeId: '', optionIds: [], recipeIds: [] };
  const count = storage.projects.list.length;
  for (const [what, beside] of [
    ['a kind', { ...none, sizeId: 'web' }],
    ['a choice', { ...none, optionIds: ['csharp'] }],
    ['a recipe', { ...none, recipeIds: ['console-csharp'] }],
    ['an example', { ...none, exampleId: storage.catalogue.examples[0]?.id ?? 'atlas' }],
  ] as const) {
    const said = await refused(storage.projects.create({ name: 'Nothing', ...beside, empty: true }));
    assert.deepEqual(
      [said.code, said.message],
      ['invalid', 'An empty project is of no kind, and has no choices, recipes or example.'],
      `an empty project beside ${what} is made`,
    );
  }
  assert.equal(storage.projects.list.length, count, 'a refused project is listed');
  /* without the flag, no kind is still no project */
  assert.equal(
    (await refused(storage.projects.create({ name: 'Nothing', ...none }))).message,
    'Choose what the project is for.',
  );
  const made = await storage.projects.create({ name: 'Nothing', ...none, empty: true });
  assert.equal(made.name, 'Nothing');
  assert.equal(made.branch, 'main');
  assert.match(made.path, /\/nothing$/);
  const project = await opened(storage, made.id);
  const root = project.solution.root;
  assert.equal(root.kind, 'structure-solution');
  assert.deepEqual(names(root), [], 'an empty project starts with something in it');
  const area = await project.solution.add(root, 'structure-area');
  assert.equal(area.item.parent, root, 'an empty project takes no first area');
});

test('another window hears of the project in its list, and is not told to draw everything again', async () => {
  const mine = await page();
  const other = await page(mine.server);
  const count = other.storage.projects.list.length;
  const made = await mine.storage.projects.create({ name: 'Shared', ...web, recipeIds: all(mine.storage, web) });
  await soon(200);
  assert.equal(other.storage.projects.list.length, count + 1);
  assert.equal(nth(other.storage.projects.list, 0).id, made.id);
  assert.equal(other.listed(), 1);
  /* and it opens there, with the same hierarchy */
  const theirs = await opened(other.storage, made.id);
  const ours = await opened(mine.storage, made.id);
  assert.deepEqual(
    [...theirs.solution.all()].map(x => x.id),
    [...ours.solution.all()].map(x => x.id),
  );
});

test('the wizard names no tool and no field of work but software: what it shows of them is what the catalogue hands it (etalii.adp spec 127, FR-020, SC-006)', () => {
  const folder = 'src/core/client/wizard';
  const files = readdirSync(folder).filter(file => /\.tsx?$/.test(file));
  assert.ok(files.length >= 6, files.join());
  /* the folders and the labels of the tools, and the fields but that of software, as words in quotes */
  const names = [
    ...toolsOf().flatMap(tool => [tool.id ?? '', tool.label ?? '']),
    ...fieldsOf()
      .filter(field => !field.software)
      .flatMap(field => [field.id ?? '', field.label ?? '']),
  ].filter(name => name.length > 1);
  assert.ok(names.length > 150, `${names.length} names`);
  const found: string[] = [];
  for (const file of files) {
    const text = readFileSync(join(folder, file), 'utf8');
    for (const name of names) {
      const quoted = new RegExp(`(['"\`])${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\1`);
      if (quoted.test(text)) {
        found.push(`${file} names ${name}`);
      }
    }
  }
  assert.deepEqual(found, []);
});
