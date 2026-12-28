/* The answers of the New Project wizard as one value (etalii.adp spec 125): what is usual is in them from the moment a
   kind of solution is chosen, so the project that is made on the first step is the one every step makes when nothing
   is changed; what keeps a project from being made; and the one rule for a name. */
import { leading, nth, present } from '../../src/core/platform/present';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  areas as areasFrom,
  questions as questionsOf,
  recipes as recipesOf,
  sizes as sizesOf,
  fields as fieldsOf,
  tools as toolsOf,
} from '../../src/core/service/common/catalogue/wizard';
import {
  askedForFields,
  cardOf,
  chooseField,
  keepProposed,
  keepTool,
  toolOptions,
  toolsOfFields,
  type FieldTool,
} from '../../src/core/client/wizard/wizard-fields';
import { SOFTWARE } from '../../src/core/platform/kind';
import { areasOf, entryOf, keepArea, keptRemote, linesOf, matches } from '../../src/core/client/wizard/wizard-answers';
import {
  asLastTime,
  isAsLastTime,
  leftOf,
  remembered,
  rememberedNow,
  restored,
  type Offer,
} from '../../src/core/client/wizard/restored';
import {
  existingSays,
  locationRefusal,
  refusalStep,
  switchOption,
  keptOf,
  madeOf,
  noAnswers,
  offeredOf,
  requestOf,
  asksNoRecipes,
  goesOn,
  startEmpty,
  startWithExample,
  startWithSize,
  started,
  stopsOf,
  type AnswerRecipe,
  type AnswerSize,
} from '../../src/core/client/wizard/choices';
import { fits, projectNameOf, projectNameRefusal } from '../../src/core/storage/rules/names-and-paths';

const SIZES = sizesOf() as AnswerSize[];
const RECIPES = recipesOf().map(recipe => ({
  id: recipe.id ?? '',
  count: 1,
  sizes: recipe.sizes ?? [],
  needs: recipe.needs ?? [],
})) satisfies AnswerRecipe[];
const example = { id: 'atlas', name: 'Atlas Platform', summary: '', branch: 'develop' };

test('answers of a kind alone are whole: its usual choices, every recipe those bring, main, and nowhere typed', () => {
  assert.equal(SIZES.length, 6);
  for (const size of SIZES) {
    const answers = noAnswers('w1');
    startWithSize(answers, size);
    answers.name = 'Mine';
    const request = requestOf(answers, RECIPES, '');
    assert.deepEqual(request.optionIds, [...size.suggests], `${size.id} does not start from what is usual`);
    assert.deepEqual(
      request.recipeIds,
      RECIPES.filter(recipe => fits(recipe, size.id, new Set(size.suggests))).map(recipe => recipe.id),
      `${size.id} does not keep every recipe its usual choices bring, in the wizard's order`,
    );
    assert.ok(request.recipeIds.length > 0, `${size.id} would start with nothing`);
    assert.deepEqual(
      { ...request, optionIds: [], recipeIds: [] },
      {
        name: 'Mine',
        path: '',
        branch: 'main',
        workspaceId: 'w1',
        sizeId: size.id,
        optionIds: [],
        recipeIds: [],
        exampleId: '',
        remote: '',
        empty: false,
      },
    );
  }
});

test('a recipe that is put aside is not asked for, and a choice that is taken out takes its recipes with it', () => {
  const answers = noAnswers();
  startWithSize(
    answers,
    present(
      SIZES.find(size => size.id === 'web'),
      "SIZES.find(size => size.id === 'web')",
    ),
  );
  const offered = offeredOf(answers, RECIPES);
  answers.aside.add(nth(offered, 0).id);
  assert.deepEqual(
    keptOf(answers, RECIPES).map(recipe => recipe.id),
    offered.slice(1).map(recipe => recipe.id),
  );
  answers.options.delete('postgres');
  assert.ok(
    offeredOf(answers, RECIPES).every(recipe => !recipe.needs.includes('postgres')),
    'a recipe is offered for a choice that was taken out',
  );
});

test('a kind after an example is no copy, and a name the wizard gave goes with the example; a typed name stays', () => {
  const free = (wanted: string): string => `${wanted} 2`;
  const answers = noAnswers();
  assert.equal(started(answers), false);
  startWithExample(answers, example, free);
  assert.deepEqual(
    [answers.name, answers.named, answers.exampleId, answers.sizeId],
    ['Atlas Platform 2', 'suggested', 'atlas', ''],
  );
  assert.equal(requestOf(answers, RECIPES, '').recipeIds.length, 0, 'a copy of an example asks for recipes');
  startWithSize(answers, nth(SIZES, 0));
  assert.deepEqual([answers.name, answers.exampleId, answers.sizeId], ['', '', nth(SIZES, 0).id]);
  answers.name = 'Typed';
  answers.named = 'typed';
  startWithExample(answers, example, free);
  assert.equal(answers.name, 'Typed', 'a name a person typed was replaced');
  startWithSize(answers, nth(SIZES, 1));
  assert.equal(answers.name, 'Typed');
});

test('an empty project is of no kind and no example, asks for nothing, and gives way to a kind again', () => {
  const answers = noAnswers('w1');
  startWithSize(answers, nth(SIZES, 1));
  answers.name = 'Blank';
  startEmpty(answers);
  assert.equal(started(answers), true);
  assert.equal(asksNoRecipes(answers), true);
  assert.deepEqual(requestOf(answers, RECIPES, ''), {
    name: 'Blank',
    path: '',
    branch: 'main',
    workspaceId: 'w1',
    sizeId: '',
    optionIds: [],
    recipeIds: [],
    exampleId: '',
    remote: '',
    empty: true,
  });
  assert.deepEqual(stopsOf(answers, [], ''), []);
  startWithSize(answers, nth(SIZES, 0));
  assert.deepEqual([answers.empty, asksNoRecipes(answers)], [false, false]);
  startEmpty(answers);
  startWithExample(answers, example, name => name);
  assert.equal(answers.empty, false);
});

test('what stops a project is said with its step: nothing chosen, a name that cannot be used, an address that is not whole', () => {
  const answers = noAnswers();
  assert.deepEqual(stopsOf(answers, [], ''), [
    { step: 'size', why: 'Choose what the project is for.' },
    { step: 'size', why: 'A project needs a name.' },
  ]);
  startWithSize(answers, nth(SIZES, 0));
  answers.name = 'Web Shop';
  assert.deepEqual(stopsOf(answers, ['web shop'], ''), [
    { step: 'size', why: 'There is already a project called "Web Shop".' },
  ]);
  assert.deepEqual(stopsOf(answers, ['Other'], 'Fill in the owner of the address.'), [
    { step: 'repository', why: 'Fill in the owner of the address.' },
  ]);
  assert.deepEqual(stopsOf(answers, [], ''), []);
});

test('one rule for a name: empty, what no folder can be called, and taken, whatever its case and spaces', () => {
  assert.equal(projectNameOf('  Web   Shop '), 'Web Shop');
  assert.equal(projectNameRefusal('   '), 'A project needs a name.');
  for (const sign of '\\/:*?"<>|') {
    assert.equal(projectNameRefusal(`a${sign}b`), 'A name cannot contain \\ / : * ? " < > |');
  }
  assert.equal(projectNameRefusal(' web  shop ', ['Web Shop']), 'There is already a project called "web shop".');
  assert.equal(projectNameRefusal('Web Shop 2', ['Web Shop']), '');
});

test('what a project says of itself counts its items and recipes', () => {
  assert.equal(madeOf(nth(SIZES, 1), 37, 10), `${nth(SIZES, 1).label} · 37 items from 10 recipes`);
  assert.equal(madeOf(nth(SIZES, 0), 1, 1), `${nth(SIZES, 0).label} · 1 item from 1 recipe`);
});

/* what the step shows of the questions and the recipes the tools of the build bring */
const QUESTIONS = questionsOf().map(question => ({
  id: question.id ?? '',
  options: (question.options ?? []).map(option => ({
    id: option.id ?? '',
    label: option.label ?? '',
    about: option.about ?? '',
  })),
}));
const LISTED = recipesOf().map(recipe => ({
  id: recipe.id ?? '',
  name: recipe.name ?? '',
  about: recipe.about ?? '',
  area: recipe.area ?? '',
}));
const AREAS = areasFrom().map(area => ({ name: area.name ?? '' }));

test('what is typed finds a choice by every word, in any order and case, in its name or what is said of it', () => {
  assert.ok(matches('', 'Rust', 'A systems language'));
  assert.ok(matches('  ', 'Rust', 'A systems language'));
  assert.ok(matches('rust', 'Rust', 'A systems language'));
  assert.ok(matches('LANGUAGE rus', 'Rust', 'A systems language'));
  assert.ok(matches('systems', 'Rust', 'A systems language'));
  assert.ok(!matches('rust go', 'Rust', 'A systems language'));
  assert.ok(!matches('python', 'Rust', 'A systems language'));
});

test('a question is one line of what is in sight with the number of the others, opens to every choice, and what is typed leaves the choices that match of every question', () => {
  const asked = [
    {
      id: 'languages',
      options: [
        { id: 'csharp', label: 'C#', about: 'On .NET' },
        { id: 'rust', label: 'Rust', about: 'A systems language' },
        { id: 'python', label: 'Python', about: '' },
      ],
    },
    { id: 'data', options: [{ id: 'postgres', label: 'PostgreSQL', about: 'A database, with a driver for Rust' }] },
    { id: 'mobile', options: [{ id: 'swift', label: 'Swift', about: '' }] },
  ];
  const sight = new Set(['csharp', 'postgres']);
  const closed = linesOf(asked, id => sight.has(id), new Set(), '');
  assert.deepEqual(
    closed.map(line => [line.question.id, line.shown.map(option => option.id).join(), line.cards, line.more]),
    [
      ['languages', 'csharp', false, 2],
      ['data', 'postgres', false, 0],
      ['mobile', '', false, 1],
    ],
  );
  /* an open question shows every choice as a card, and stays open when all of them are in sight */
  const open = linesOf(asked, id => sight.has(id), new Set(['languages']), '');
  assert.ok(
    nth(
      linesOf(asked, () => true, new Set(['languages']), ''),
      0,
    ).cards,
  );
  assert.deepEqual(
    open.map(line => [line.shown.length, line.cards]),
    [
      [3, true],
      [1, false],
      [0, false],
    ],
  );
  /* what is typed: across the questions, whether open or not, and no question without a match */
  const found = linesOf(asked, id => sight.has(id), new Set(), 'RUST');
  assert.deepEqual(
    found.map(line => [line.question.id, line.shown.map(option => option.id).join(), line.cards, line.more]),
    [
      ['languages', 'rust', true, 0],
      ['data', 'postgres', true, 0],
    ],
  );
  assert.deepEqual(
    linesOf(asked, () => true, new Set(), 'cobol'),
    [],
  );
});

test('the recipes show by area with how many are kept and offered, an open area shows its recipes, and all of an area are kept or put aside in one act', () => {
  const areas = [{ name: 'Services' }, { name: 'Data' }, { name: 'Delivery' }];
  const offered = [
    { id: 'api', name: 'Service with an API', about: 'Its endpoints', area: 'Services' },
    { id: 'worker', name: 'Worker', about: 'Handles messages', area: 'Services' },
    { id: 'postgres', name: 'PostgreSQL database', about: 'Tables for the services', area: 'Data' },
  ];
  const answers = noAnswers();
  answers.aside.add('worker');
  const shape = (open: string[], sought: string): unknown[] =>
    areasOf(areas, offered, answers.aside, new Set(open), sought).map(line => [
      line.area.name,
      line.kept,
      line.offered,
      line.open,
      line.shown.map(recipe => recipe.id).join(),
    ]);
  /* an area nothing is offered of does not show */
  assert.deepEqual(shape([], ''), [
    ['Services', 1, 2, false, ''],
    ['Data', 1, 1, false, ''],
  ]);
  assert.deepEqual(shape(['Services'], ''), [
    ['Services', 1, 2, true, 'api,worker'],
    ['Data', 1, 1, false, ''],
  ]);
  /* what is typed opens the areas with a match, and the counts stay those of the whole area */
  assert.deepEqual(shape([], 'SERVICE'), [
    ['Services', 1, 2, true, 'api'],
    ['Data', 1, 1, true, 'postgres'],
  ]);
  assert.deepEqual(shape(['Services'], 'kafka'), []);
  /* some are kept: all are; all are kept: none is; and the other area is left as it was */
  keepArea(answers, offered, 'Services');
  assert.deepEqual([...answers.aside], []);
  keepArea(answers, offered, 'Services');
  assert.deepEqual([...answers.aside].sort(), ['api', 'worker']);
  keepArea(answers, offered, 'Services');
  assert.deepEqual([...answers.aside], []);
});

test('every choice and recipe the tools of the build bring is in the lists of its step, and one more that a tool brings is too (FR-012)', () => {
  const options = QUESTIONS.flatMap(question => question.options.map(option => option.id));
  assert.ok(options.length > 40 && new Set(options).size === options.length, 'the build brings its choices once each');
  /* closed, a question says how many choices it does not show; open, or found by its name, each of them shows */
  const closed = linesOf(QUESTIONS, () => false, new Set(), '');
  assert.equal(
    closed.reduce((count, line) => count + line.shown.length + line.more, 0),
    options.length,
  );
  const open = linesOf(QUESTIONS, () => false, new Set(QUESTIONS.map(question => question.id)), '');
  assert.deepEqual(
    open.flatMap(line => line.shown.map(option => option.id)),
    options,
  );
  for (const question of QUESTIONS) {
    for (const option of question.options) {
      const found = linesOf(QUESTIONS, () => false, new Set(), option.label);
      assert.ok(
        found.some(line => line.question.id === question.id && line.shown.some(shown => shown.id === option.id)),
        `${option.label} is not found by its name`,
      );
    }
  }
  /* the recipes: every one under its area, open or found by its name */
  assert.ok(LISTED.length > 20);
  const everyArea = new Set(AREAS.map(area => area.name));
  assert.deepEqual(
    areasOf(AREAS, LISTED, new Set(), everyArea, '')
      .flatMap(line => line.shown.map(recipe => recipe.id))
      .sort(),
    LISTED.map(recipe => recipe.id).sort(),
  );
  assert.equal(
    areasOf(AREAS, LISTED, new Set(), new Set(), '').reduce((count, line) => count + line.offered, 0),
    LISTED.length,
  );
  for (const recipe of LISTED) {
    assert.ok(
      areasOf(AREAS, LISTED, new Set(), new Set(), recipe.name).some(line =>
        line.shown.some(shown => shown.id === recipe.id),
      ),
      `${recipe.name} is not found by its name`,
    );
  }
  /* what another tool brings: a choice of a question that is there, a question and a recipe of an area of its own */
  const more = [
    {
      ...nth(QUESTIONS, 0),
      options: [...nth(QUESTIONS, 0).options, { id: 'cobol', label: 'COBOL', about: 'On a mainframe' }],
    },
    ...QUESTIONS.slice(1),
    { id: 'ledgers', options: [{ id: 'ledger', label: 'Ledger', about: 'Double entry' }] },
  ];
  const lines = linesOf(more, () => false, new Set(), '');
  assert.equal(nth(lines, 0).more, nth(QUESTIONS, 0).options.length + 1);
  assert.equal(lines.at(-1)?.more, 1);
  assert.deepEqual(
    linesOf(more, () => false, new Set(), 'mainframe').map(line => line.shown.map(option => option.id).join()),
    ['cobol'],
  );
  const brought = [
    ...LISTED,
    { id: 'books', name: 'Bookkeeping', about: 'A ledger and its accounts', area: 'Finance' },
  ];
  const finance = areasOf([...AREAS, { name: 'Finance' }], brought, new Set(), new Set(['Finance']), '').at(-1);
  assert.deepEqual(
    [finance?.area.name, finance?.offered, finance?.shown.map(recipe => recipe.id).join()],
    ['Finance', 1, 'books'],
  );
});

/* what each kind of solution is asked about, and what is offered now */
const ASKED = (sizeId: string): Set<string> =>
  new Set(
    questionsOf()
      .filter(question => !question.sizes?.length || question.sizes.includes(sizeId))
      .flatMap(question => (question.options ?? []).map(option => option.id ?? '')),
  );
/* the tools a project can start with, as the page reads them */
const TOOLS: FieldTool[] = toolsOf().map(tool => ({
  id: tool.id ?? '',
  field: tool.field ?? '',
  option: tool.option ?? '',
  usual: !!tool.usual,
  here: tool.here !== false,
}));
const OFFER: Offer = {
  sizes: SIZES,
  examples: [example],
  asked: ASKED,
  recipes: RECIPES,
  workspaces: ['w1', 'w2'],
  services: ['github', 'gitlab'],
  steps: 7,
  fields: fieldsOf().map(field => field.id ?? ''),
  toolsOf: fields => toolOptions(fields, TOOLS),
};
const size = (id: string): AnswerSize => SIZES.find(one => one.id === id) ?? nth(SIZES, 0);
const sorted = (set: Iterable<string>): string[] => [...set].sort();

test('another kind of solution keeps what a person switched where it is asked about it, replaces what was only usual, and keeps aside what is still offered (FR-013)', () => {
  const answers = noAnswers('w1');
  startWithSize(answers, size('service'), ASKED('service'), RECIPES);
  const usual = new Set(size('service').suggests);
  /* a person adds Python and Redis, and takes a usual choice out */
  const out = size('service').suggests.find(option => ASKED('distributed').has(option)) ?? '';
  for (const option of ['python', 'redis', out]) {
    assert.ok(ASKED('service').has(option) && usual.has(option) === (option === out), option);
    switchOption(answers, option);
  }
  const first = nth(offeredOf(answers, RECIPES), 0).id;
  answers.aside.add(first);
  startWithSize(answers, size('distributed'), ASKED('distributed'), RECIPES);
  /* what is usual for the new kind, with what the person did applied in the direction they did it */
  const expected = new Set(size('distributed').suggests);
  expected.add('python');
  expected.add('redis');
  expected.delete(out);
  assert.deepEqual(sorted(answers.options), sorted(expected));
  assert.deepEqual(sorted(answers.touched), sorted(['python', 'redis', out]));
  assert.equal(
    answers.aside.has(first),
    offeredOf(answers, RECIPES).some(recipe => recipe.id === first),
  );
  /* what was only usual is replaced: nothing of a backend service's own usual choices is left but by the above */
  const plain = noAnswers('w1');
  startWithSize(plain, size('service'), ASKED('service'), RECIPES);
  startWithSize(plain, size('console'), ASKED('console'), RECIPES);
  assert.deepEqual(sorted(plain.options), sorted(size('console').suggests));
  assert.deepEqual([...plain.touched], []);
  /* a choice the new kind is not asked about is not made, and is no longer the person's */
  const mobile = [...ASKED('mobile')].find(option => !ASKED('console').has(option)) ?? '';
  assert.ok(mobile);
  const app = noAnswers('w1');
  startWithSize(app, size('mobile'), ASKED('mobile'), RECIPES);
  if (app.options.has(mobile)) {
    switchOption(app, mobile);
  }
  switchOption(app, mobile);
  startWithSize(app, size('console'), ASKED('console'), RECIPES);
  assert.deepEqual([app.options.has(mobile), app.touched.has(mobile)], [false, false]);
  /* an example or an empty project in between loses nothing of it, and asks for none of it */
  const back = noAnswers('w1');
  startWithSize(back, size('service'), ASKED('service'), RECIPES);
  switchOption(back, 'python');
  startWithExample(back, example, name => name);
  assert.deepEqual(requestOf(back, RECIPES, '').optionIds, []);
  startEmpty(back);
  assert.deepEqual(requestOf(back, RECIPES, '').optionIds, []);
  startWithSize(back, size('distributed'), ASKED('distributed'), RECIPES);
  assert.ok(back.options.has('python') && back.touched.has('python'));
});

test('answers that were left are written without an address, and gone on with as they were (FR-014, FR-017)', () => {
  const answers = noAnswers('w2');
  assert.equal(leftOf(answers, 0, undefined, new Date()), undefined);
  startWithSize(answers, size('web'), ASKED('web'), RECIPES);
  answers.name = 'Meter portal';
  answers.branch = 'trunk';
  switchOption(answers, 'redis');
  const aside = nth(offeredOf(answers, RECIPES), 0).id;
  answers.aside.add(aside);
  /* where the repository goes: the parts a hosting service asks, never an address, never the repository's name, and no
     part that is written as a user name, a password or a token is */
  assert.equal(keptRemote('none', {}), undefined);
  assert.deepEqual(keptRemote('other', { owner: 'x' }), { host: 'other', fields: {} });
  assert.deepEqual(
    keptRemote('github', {
      owner: 'etalii-adp',
      name: 'meter-portal',
      project: 'https://user:ghp_secret@github.com/x',
      namespace: 'user:token',
      workspace: 'me@host',
    }),
    { host: 'github', fields: { owner: 'etalii-adp' } },
  );
  const at = new Date('2026-12-24T12:50:00Z');
  const left = leftOf(answers, 3, keptRemote('github', { owner: 'etalii-adp' }), at);
  assert.ok(left);
  const text = JSON.stringify({ version: 3, left });
  assert.ok(!/:\/\/|@|address|typed"\s*:\s*"http/.test(text), text);
  const entry = entryOf(text, new Date('2026-12-25T00:00:00Z'));
  assert.deepEqual(entry?.left, left);
  const again = restored(left, OFFER);
  assert.deepEqual(
    [
      again?.step,
      again?.gone,
      again?.remote,
      again?.answers.name,
      again?.answers.sizeId,
      again?.answers.workspace,
      again?.answers.branch,
    ],
    [3, 0, { host: 'github', fields: { owner: 'etalii-adp' } }, 'Meter portal', 'web', 'w2', 'trunk'],
  );
  assert.deepEqual(sorted(again?.answers.options ?? []), sorted(answers.options));
  assert.deepEqual([...(again?.answers.touched ?? [])], ['redis']);
  assert.deepEqual([...(again?.answers.aside ?? [])], [aside]);
  assert.deepEqual(
    requestOf(again?.answers ?? noAnswers(), RECIPES, ''),
    requestOf(answers, RECIPES, ''),
    'the project that is made after going on is the one that was being made',
  );
  /* a copy of an example and an empty project are gone on with too */
  const copy = noAnswers('w1');
  startWithExample(copy, example, name => name);
  const copied = leftOf(copy, 4, undefined, at);
  assert.deepEqual(copied?.start, { example: 'atlas' });
  assert.equal(restored(copied, OFFER)?.answers.exampleId, 'atlas');
  const blank = noAnswers('w1');
  startEmpty(blank);
  assert.equal(restored(leftOf(blank, 0, undefined, at) ?? left, OFFER)?.answers.empty, true);
});

test('what was kept and is no longer offered is left out and counted, and nothing is gone on with when its kind or example is gone (FR-016)', () => {
  const answers = noAnswers('w9');
  startWithSize(answers, size('web'), ASKED('web'), RECIPES);
  const left = leftOf(answers, 9, keptRemote('bitbucket', { workspace: 'team' }), new Date());
  assert.ok(left);
  left.chosen.push('cobol');
  left.touched.push('cobol');
  left.aside.push('mainframe-recipe');
  const again = restored(left, OFFER);
  /* a choice, a recipe, a workspace and a hosting service: four things */
  assert.equal(again?.gone, 4);
  assert.deepEqual(
    [again.answers.workspace, again.remote, again.step, again.answers.options.has('cobol')],
    ['w1', undefined, 6, false],
  );
  assert.deepEqual([...again.answers.touched], []);
  assert.deepEqual([...again.answers.aside], []);
  assert.equal(restored({ ...left, start: { size: 'mainframe' } }, OFFER), undefined);
  assert.equal(restored({ ...left, start: { example: 'gone' } }, OFFER), undefined);
  /* another address was only chosen, and is not a hosting service that can be gone */
  assert.deepEqual(restored({ ...left, remote: { host: 'other', fields: {} } }, OFFER)?.remote, {
    host: 'other',
    fields: {},
  });
});

test('what the browser keeps is read with suspicion: no JSON, another version or shape, an address in it, or answers older than 30 days (contract kept-answers, rules 1 to 4)', () => {
  const now = new Date('2026-12-24T12:00:00Z');
  const answers = noAnswers('w1');
  startWithSize(answers, size('web'), ASKED('web'), RECIPES);
  const left = leftOf(answers, 1, keptRemote('github', { owner: 'etalii-adp' }), new Date('2026-12-20T12:00:00Z'));
  const last = remembered(undefined, answers, RECIPES, keptRemote('github', { owner: 'etalii-adp' }));
  const good = { version: 3, left, last };
  assert.deepEqual(entryOf(JSON.stringify(good), now), good);
  assert.deepEqual(entryOf('{"version":3}', now), { version: 3 });
  /* what was kept before the fields of work is still read (etalii.adp spec 127, FR-027): a kind of solution was of the
     field of software */
  const { fields: _leftFields, ...leftThen } = present(left, 'left');
  const { fields: _lastFields, ...lastThen } = last;
  assert.deepEqual(entryOf(JSON.stringify({ version: 1, left: leftThen, last: lastThen }), now), {
    version: 3,
    left: { ...leftThen, fields: [SOFTWARE], step: leftThen.step + 1 },
    last: { ...lastThen, fields: [] },
  });
  /* and what was kept before the step of the tools: a step after the first is one further, the first is the first */
  assert.deepEqual(entryOf(JSON.stringify({ version: 2, left, last }), now), {
    version: 3,
    left: { ...left, step: present(left, 'left').step + 1 },
    last,
  });
  assert.equal(entryOf(JSON.stringify({ version: 2, left: { ...left, step: 0 } }), now)?.left?.step, 0);
  assert.deepEqual(
    restored(
      present(
        present(entryOf(JSON.stringify({ version: 1, left: leftThen }), now), 'what entryOf answers').left,
        'its left',
      ),
      OFFER,
    )?.answers.fields,
    [SOFTWARE],
  );
  for (const bad of [
    '',
    'not json',
    'null',
    '[]',
    '"text"',
    JSON.stringify({ ...good, version: 4 }),
    JSON.stringify({ ...good, left: { ...left, fields: 'software' } }),
    JSON.stringify({ ...good, last: { ...last, fields: [1] } }),
    JSON.stringify({ left, last }),
    JSON.stringify({ ...good, more: 1 }),
    JSON.stringify({ ...good, left: { ...left, step: 'three' } }),
    JSON.stringify({ ...good, left: { ...left, start: {} } }),
    JSON.stringify({ ...good, left: { ...left, start: { size: 'web', example: 'atlas' } } }),
    JSON.stringify({ ...good, left: { ...left, chosen: [1] } }),
    JSON.stringify({ ...good, left: { ...left, at: 'yesterday' } }),
    JSON.stringify({ ...good, last: { ...last, kinds: { web: { chosen: 'all', aside: [] } } } }),
    /* an address, wherever it is put: as a field of its own, in place of a part, and beside another address */
    JSON.stringify({ ...good, left: { ...left, address: 'https://user:token@github.com/x/y.git' } }),
    JSON.stringify({ ...good, left: { ...left, remote: { host: 'github', fields: {}, address: 'https://x' } } }),
    JSON.stringify({ ...good, left: { ...left, remote: { host: 'github', fields: { owner: 'user:token@host' } } } }),
    JSON.stringify({ ...good, left: { ...left, remote: { host: 'other', fields: { typed: 'git.example/x' } } } }),
    JSON.stringify({ ...good, last: { ...last, remote: { host: 'https://user:token@github.com', fields: {} } } }),
  ]) {
    assert.equal(entryOf(bad, now), undefined, bad.slice(0, 120));
  }
  /* 30 days are kept, a day more is not; what the last project remembers has no age */
  const old = (at: string): unknown => entryOf(JSON.stringify({ ...good, left: { ...left, at } }), now)?.left;
  assert.ok(old('2026-11-24T12:00:00Z'));
  assert.equal(old('2026-11-23T12:00:00Z'), undefined);
  assert.deepEqual(entryOf(JSON.stringify({ ...good, left: { ...left, at: '2026-01-01T00:00:00Z' } }), now), {
    version: 3,
    last,
  });
});

test('a project that was made remembers its hosting service, workspace and branch, and for its kind its choices, to start from as last time (FR-018, FR-019)', () => {
  const answers = noAnswers('w2');
  startWithSize(answers, size('web'), ASKED('web'), RECIPES);
  switchOption(answers, 'vue');
  switchOption(answers, 'react');
  answers.branch = 'trunk';
  const aside = nth(offeredOf(answers, RECIPES), 0).id;
  answers.aside.add(aside);
  answers.aside.add('not-offered');
  const last = remembered(undefined, answers, RECIPES, keptRemote('github', { owner: 'etalii-adp', name: 'x' }));
  assert.deepEqual(
    [
      last.remote,
      last.workspace,
      last.branch,
      Object.keys(last.kinds),
      present(last.kinds.web, 'last.kinds.web').aside,
    ],
    [{ host: 'github', fields: { owner: 'etalii-adp' } }, 'w2', 'trunk', ['web'], [aside]],
  );
  assert.ok(!JSON.stringify(last).includes('://'));
  /* another address is not what the next project goes to; a copy and an empty project remember no choices, and keep
     those of the kinds */
  const copy = noAnswers('w1');
  startWithExample(copy, example, name => name);
  const after = remembered(last, copy, RECIPES, keptRemote('other', {}));
  assert.deepEqual([after.remote, after.workspace, Object.keys(after.kinds)], [undefined, 'w1', ['web']]);
  /* filled in for the next where it is still offered */
  assert.deepEqual(rememberedNow(last, OFFER), {
    fields: [SOFTWARE],
    workspace: 'w2',
    branch: 'trunk',
    remote: { host: 'github', fields: { owner: 'etalii-adp' } },
  });
  assert.deepEqual(rememberedNow({ ...last, workspace: 'w9', remote: { host: 'sourcehut', fields: {} } }, OFFER), {
    fields: [SOFTWARE],
    workspace: '',
    branch: 'trunk',
    remote: undefined,
  });
  /* as last time: the choices of that project in place of the usual ones, each the person's own where it differs */
  const next = noAnswers('w1');
  startWithSize(next, size('web'), ASKED('web'), RECIPES);
  assert.equal(isAsLastTime(next, present(last.kinds.web, 'last.kinds.web'), ASKED('web')), false);
  const gone = asLastTime(
    next,
    { chosen: [...present(last.kinds.web, 'last.kinds.web').chosen, 'cobol'], aside: [aside, 'gone-recipe'] },
    size('web'),
    ASKED('web'),
    RECIPES,
  );
  assert.equal(gone, 2);
  assert.deepEqual(sorted(next.options), sorted(answers.options));
  assert.deepEqual(sorted(next.touched), ['react', 'vue']);
  assert.deepEqual([...next.aside], [aside]);
  assert.equal(isAsLastTime(next, present(last.kinds.web, 'last.kinds.web'), ASKED('web')), true);
  /* and what differs goes with the person to another kind */
  startWithSize(next, size('mobile'), ASKED('mobile'), RECIPES);
  assert.equal(next.options.has('vue'), ASKED('mobile').has('vue'));
});

test('a location that holds a project or a repository is said before the project is made, and a refusal names the step it is about (FR-023, FR-024)', () => {
  const listed = [
    { name: 'Atlas Platform', path: '/data/me/atlas-platform' },
    { name: 'Meter hub', path: 'C:\\git\\meter-hub' },
  ];
  assert.equal(locationRefusal('/data/me/atlas-platform/', listed), 'Atlas Platform is kept in this folder already.');
  assert.equal(locationRefusal(' C:/git/meter-hub ', listed), 'Meter hub is kept in this folder already.');
  assert.equal(locationRefusal('/data/me/atlas', listed), '');
  assert.equal(locationRefusal('', [{ name: 'Nowhere', path: '' }]), '');
  /* it stops the project, with its step */
  const answers = noAnswers('w1');
  startWithSize(answers, nth(SIZES, 0));
  answers.name = 'Second';
  assert.deepEqual(stopsOf(answers, [], '', locationRefusal('/data/me/atlas-platform', listed)), [
    { step: 'location', why: 'Atlas Platform is kept in this folder already.' },
  ]);
  /* a repository that is there: what happens is said, and nothing where the project gets one of its own */
  assert.equal(existingSays(null), '');
  assert.equal(existingSays({ folder: '', remotes: [] }), '');
  assert.equal(existingSays({ folder: '/git/mono', remotes: [] }), 'Joins the repository at /git/mono');
  assert.equal(
    existingSays({ folder: '/git/mono', remotes: [{ name: 'origin' }] }),
    'Joins the repository at /git/mono, and keeps its remotes',
  );
  /* what the storage refuses, by the step it is about */
  assert.equal(refusalStep('taken', 'There is already a project called "X".', false), 'name');
  assert.equal(refusalStep('invalid', 'A name cannot contain \\ / : * ? " < > |', true), 'name');
  assert.equal(refusalStep('not-empty', '/git/x is not empty. Choose an empty folder.', true), 'location');
  assert.equal(
    refusalStep('not-a-folder', 'x is not a whole path. Enter the folder as your computer names it.', false),
    'location',
  );
  assert.equal(refusalStep('outside', '/etc is not a folder in /data.', false), 'location');
  assert.equal(refusalStep('invalid', '"a b" is not a name a branch can have.', false), 'location');
  assert.equal(refusalStep('incomplete', 'Enter the address of the repository.', true), 'repository');
  assert.equal(refusalStep('git', 'The address is not one git takes.', true), 'repository');
  /* with no remote asked for, nothing is about the repository; what says nothing of a step is said with the name */
  assert.equal(refusalStep('git', 'The address is not one git takes.', false), 'name');
  assert.equal(refusalStep('', 'The storage does not answer.', false), 'name');
});

/* etalii.adp spec 127: a project is for one or more fields of work, of which software is one */
test('a field brings the tools that are usual for it, more than one field holds, and a field that goes takes its tools with it (FR-005, FR-023)', () => {
  const others = fieldsOf().filter(field => !field.software);
  const [first, second] = leading(
    others.map(field => field.id ?? ''),
    2,
  );
  const usual = (field: string): string[] =>
    toolsOfFields([field], TOOLS)
      .filter(tool => tool.usual)
      .map(tool => tool.option);
  const answers = noAnswers();
  assert.equal(started(answers), false);
  chooseField(answers, first, TOOLS);
  assert.ok(started(answers));
  assert.deepEqual(answers.fields, [first]);
  assert.deepEqual(sorted(answers.options), sorted(usual(first)));
  assert.ok(usual(first).length >= 1);
  /* the project of the field alone: no size, the choices of its usual tools, and their recipes */
  answers.name = 'Quartet';
  assert.deepEqual(stopsOf(answers, [], ''), []);
  const request = requestOf(answers, RECIPES, '');
  assert.deepEqual([request.sizeId, sorted(request.optionIds), request.empty], ['', sorted(usual(first)), false]);
  assert.deepEqual(
    sorted(request.recipeIds),
    sorted(
      toolsOf()
        .filter(tool => usual(first).includes(tool.option ?? ''))
        .map(tool => tool.recipe ?? ''),
    ),
  );
  /* a second field beside it */
  chooseField(answers, second, TOOLS);
  assert.deepEqual(answers.fields, [first, second]);
  assert.deepEqual(sorted(answers.options), sorted([...usual(first), ...usual(second)]));
  /* a tool a person keeps is theirs, and one they put back stays put back when the field is chosen again */
  const other = present(
    toolsOfFields([second], TOOLS).find(tool => !tool.usual),
    'the one asked of toolsOfFields',
  );
  const put = present(
    toolsOfFields([second], TOOLS).find(tool => tool.usual),
    'the one asked of toolsOfFields',
  );
  keepTool(answers, other, TOOLS);
  keepTool(answers, put, TOOLS);
  assert.ok(answers.options.has(other.option) && !answers.options.has(put.option));
  chooseField(answers, second, TOOLS);
  assert.deepEqual(answers.fields, [first]);
  assert.deepEqual(sorted(answers.options), sorted(usual(first)));
  chooseField(answers, second, TOOLS);
  assert.ok(!answers.options.has(put.option), 'a tool that was put back came back');
  /* a field with no tool kept makes no project, and says so */
  chooseField(answers, first, TOOLS);
  for (const tool of toolsOfFields([second], TOOLS)) {
    if (answers.options.has(tool.option)) {
      keepTool(answers, tool, TOOLS);
    }
  }
  assert.deepEqual(stopsOf(answers, [], ''), [{ step: 'size', why: 'Keep a tool to start with.' }]);
  /* a tool that does not run here is not kept */
  const away = { ...other, here: false };
  keepTool(answers, away, [away]);
  assert.ok(!answers.options.has(away.option));
});

test('software is one field: it asks its kind, a kind is of it, and the tools of the other fields stay through a change of kind (FR-006, FR-024)', () => {
  const other = fieldsOf().find(field => !field.software)?.id ?? '';
  const answers = noAnswers();
  answers.name = 'Shop';
  chooseField(answers, SOFTWARE, TOOLS);
  assert.deepEqual([answers.fields, answers.sizeId, [...answers.options]], [[SOFTWARE], '', []]);
  assert.deepEqual(stopsOf(answers, [], ''), [{ step: 'size', why: 'Choose what kind of software it is.' }]);
  assert.deepEqual(offeredOf(answers, RECIPES), []);
  assert.deepEqual([started(answers), goesOn(answers)], [true, false], 'software goes on before its kind is said');
  /* the kind alone makes what it made before the fields: the same request */
  startWithSize(answers, size('web'), ASKED('web'), RECIPES, toolOptions(answers.fields, TOOLS));
  const alone = noAnswers();
  alone.name = 'Shop';
  startWithSize(alone, size('web'), ASKED('web'), RECIPES);
  assert.deepEqual(alone.fields, [SOFTWARE], 'a kind of solution is of the field of software');
  assert.deepEqual(requestOf(answers, RECIPES, ''), requestOf(alone, RECIPES, ''));
  /* another field beside it: its tools are chosen with the kind's choices, and stay when the kind changes */
  chooseField(answers, other, TOOLS, ASKED('web'));
  const brought = [...toolOptions([other], TOOLS)].filter(option => answers.options.has(option));
  assert.ok(brought.length >= 1);
  startWithSize(answers, size('console'), ASKED('console'), RECIPES, toolOptions(answers.fields, TOOLS));
  assert.ok(brought.every(option => answers.options.has(option)));
  assert.ok(size('console').suggests.every(option => answers.options.has(option)));
  /* software goes: its kind and its choices go, and the tools of the other field are the project */
  chooseField(answers, SOFTWARE, TOOLS, ASKED('console'));
  assert.deepEqual([answers.fields, answers.sizeId], [[other], '']);
  assert.deepEqual(sorted(answers.options), sorted(brought));
  /* a copy of an example is of no field, and a field after it starts from the field alone */
  startWithExample(answers, example, name => name);
  assert.deepEqual(answers.fields, []);
  chooseField(answers, other, TOOLS);
  assert.deepEqual([answers.exampleId, answers.fields, answers.name], ['', [other], 'Shop']);
  /* the questions of today are asked for software alone */
  const asked = questionsOf().map(question => ({ id: question.id, fields: question.fields ?? [] }));
  assert.deepEqual(askedForFields(asked, [other]), []);
  assert.equal(askedForFields(asked, [other, SOFTWARE]).length, asked.length);
});

test('the fields are kept with what is left and remembered with the last project (FR-027)', () => {
  const other = fieldsOf().find(field => !field.software)?.id ?? '';
  const answers = noAnswers('w1');
  chooseField(answers, other, TOOLS);
  answers.name = 'Quartet';
  const left = leftOf(answers, 0, undefined, new Date('2026-12-25T12:00:00Z'));
  assert.deepEqual([left?.start, left?.fields], [{ fields: true }, [other]]);
  const entry = entryOf(JSON.stringify({ version: 3, left }), new Date('2026-12-26T00:00:00Z'));
  const again = restored(present(present(entry, 'entry').left, 'entry.left'), OFFER);
  assert.deepEqual(
    [again?.answers.fields, sorted(present(again, 'again').answers.options), again?.gone],
    [[other], sorted(answers.options), 0],
  );
  /* a field that is no longer offered is left out and counted, and nothing is gone on with when none is left */
  assert.equal(restored({ ...present(left, 'left'), fields: ['alchemy'] }, OFFER), undefined);
  const less = restored({ ...present(left, 'left'), fields: [other, 'alchemy'] }, OFFER);
  assert.deepEqual([less?.answers.fields, less?.gone], [[other], 1]);
  /* the last project remembers its fields; a copy of an example leaves them as they were */
  const last = remembered(undefined, answers, RECIPES, undefined);
  assert.deepEqual(last.fields, [other]);
  const copy = noAnswers('w1');
  startWithExample(copy, example, name => name);
  assert.deepEqual(remembered(last, copy, RECIPES, undefined).fields, [other]);
  assert.deepEqual(rememberedNow({ ...last, fields: [other, 'alchemy'] }, OFFER).fields, [other]);
});

test('a proposal that is kept brings its tool and the field of that tool alone, and a choice of the detailed way brings software with that choice made (FR-011, FR-013)', () => {
  const tool = present(
    TOOLS.find(one => one.field !== SOFTWARE && !one.usual && one.here),
    'the one asked of TOOLS',
  );
  const answers = noAnswers('w1');
  keepProposed(answers, { tool: tool.id }, TOOLS);
  assert.deepEqual([answers.fields, sorted(answers.options)], [[tool.field], [tool.option]]);
  /* put back: the field stays, as a person may be choosing in it */
  keepProposed(answers, { tool: tool.id }, TOOLS);
  assert.deepEqual([answers.fields, sorted(answers.options)], [[tool.field], []]);
  /* in a field that is chosen already, the tools that are kept stay */
  const usual = present(
    toolsOfFields([tool.field], TOOLS).find(one => one.usual && one.here),
    'the one asked of toolsOfFields',
  );
  keepProposed(answers, { tool: usual.id }, TOOLS);
  keepProposed(answers, { tool: tool.id }, TOOLS);
  assert.deepEqual(sorted(answers.options), sorted([tool.option, usual.option]));
  /* a choice of the detailed way: software, which asks its kind, and the choice stays through the kind that asks it */
  const choice = nth([...ASKED('console')], 0);
  keepProposed(answers, { choice }, TOOLS);
  assert.deepEqual([answers.fields, answers.options.has(choice), answers.sizeId], [[tool.field, SOFTWARE], true, '']);
  startWithSize(
    answers,
    present(
      SIZES.find(size => size.id === 'console'),
      'the one asked of SIZES',
    ),
    ASKED('console'),
    RECIPES,
    toolOptions(answers.fields, TOOLS),
  );
  assert.ok(answers.options.has(choice) && answers.options.has(tool.option));
  /* one that does not run here is not kept, and one nobody offers is nothing */
  const fresh = noAnswers('w1');
  keepProposed(fresh, { tool: 'away' }, [{ ...tool, id: 'away', here: false }]);
  keepProposed(fresh, { tool: 'nobody' }, TOOLS);
  keepProposed(fresh, {}, TOOLS);
  assert.deepEqual([fresh.fields, fresh.options.size], [[], 0]);
});

test('the card of a tool says what it is and what a project starts with, under the tool where there is room and over it where there is none (FR-018)', () => {
  const tool = {
    label: 'Score',
    about: 'Write sheet music.',
    picture: 'tools/packages/pictures/score.webp',
    here: true,
  };
  const card = cardOf(tool, 'Music', ['Score'], { left: 100, top: 200, bottom: 224 }, 1280, 800);
  assert.deepEqual(card, {
    label: 'Score',
    about: 'Write sheet music.',
    picture: '../tools/packages/pictures/score.webp',
    starts: 'The project starts with "Score" in Music.',
    here: true,
    top: 230,
    left: 100,
  });
  /* near the bottom it is over the tool, near the right side it stays in the window */
  const low = cardOf(tool, '', ['A', 'B'], { left: 1200, top: 700, bottom: 724 }, 1280, 800);
  assert.deepEqual([low.top, low.left, low.starts], [364, 974, 'The project starts with "A" and "B".']);
  /* one that does not run here says so, and one with nothing to start with says nothing of it */
  const away = cardOf({ ...tool, here: false, picture: '' }, 'Music', [], { left: 0, top: 0, bottom: 20 }, 1280, 800);
  assert.deepEqual([away.here, away.picture, away.starts, away.left], [false, '', '', 6]);
});
