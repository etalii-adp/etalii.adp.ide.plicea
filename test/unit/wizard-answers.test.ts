/* The answers of the New Project wizard as one value (etalii.adp spec 125): what is usual is in them from the moment a
   kind of solution is chosen, so the project that is made on the first step is the one every step makes when nothing
   is changed; what keeps a project from being made; and the one rule for a name. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  areas as areasFrom,
  questions as questionsOf,
  recipes as recipesOf,
  sizes as sizesOf,
} from '../../src/core/service/common/catalogue/wizard';
import {
  areasOf,
  keepArea,
  keptOf,
  linesOf,
  matches,
  madeOf,
  noAnswers,
  offeredOf,
  requestOf,
  asksNoRecipes,
  startEmpty,
  startWithExample,
  startWithSize,
  started,
  stopsOf,
  type AnswerRecipe,
  type AnswerSize,
} from '../../src/core/client/wizard/wizard-answers';
import { fits, projectNameOf, projectNameRefusal } from '../../src/core/storage/rules';

const SIZES = sizesOf() as unknown as AnswerSize[];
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
    SIZES.find(size => size.id === 'web')!,
  );
  const offered = offeredOf(answers, RECIPES);
  answers.aside.add(offered[0].id);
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
  startWithSize(answers, SIZES[0]);
  assert.deepEqual([answers.name, answers.exampleId, answers.sizeId], ['', '', SIZES[0].id]);
  answers.name = 'Typed';
  answers.named = 'typed';
  startWithExample(answers, example, free);
  assert.equal(answers.name, 'Typed', 'a name a person typed was replaced');
  startWithSize(answers, SIZES[1]);
  assert.equal(answers.name, 'Typed');
});

test('an empty project is of no kind and no example, asks for nothing, and gives way to a kind again', () => {
  const answers = noAnswers('w1');
  startWithSize(answers, SIZES[1]);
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
  startWithSize(answers, SIZES[0]);
  assert.deepEqual([answers.empty, asksNoRecipes(answers)], [false, false]);
  startEmpty(answers);
  startWithExample(answers, example, name => name);
  assert.equal(answers.empty, false);
});

test('what stops a project is said with its step: nothing chosen, a name that cannot be used, an address that is not whole', () => {
  const answers = noAnswers();
  assert.deepEqual(stopsOf(answers, [], ''), [
    { step: 'size', why: 'Choose what you are building.' },
    { step: 'size', why: 'A project needs a name.' },
  ]);
  startWithSize(answers, SIZES[0]);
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
  assert.equal(madeOf(SIZES[1], 37, 10), `${SIZES[1].label} · 37 items from 10 recipes`);
  assert.equal(madeOf(SIZES[0], 1, 1), `${SIZES[0].label} · 1 item from 1 recipe`);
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
  assert.ok(linesOf(asked, () => true, new Set(['languages']), '')[0].cards);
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
    { ...QUESTIONS[0], options: [...QUESTIONS[0].options, { id: 'cobol', label: 'COBOL', about: 'On a mainframe' }] },
    ...QUESTIONS.slice(1),
    { id: 'ledgers', options: [{ id: 'ledger', label: 'Ledger', about: 'Double entry' }] },
  ];
  const lines = linesOf(more, () => false, new Set(), '');
  assert.equal(lines[0].more, QUESTIONS[0].options.length + 1);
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
