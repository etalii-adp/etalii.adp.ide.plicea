/* The answers of the New Project wizard as one value (etalii.adp spec 125): what is usual is in them from the moment a
   kind of solution is chosen, so the project that is made on the first step is the one every step makes when nothing
   is changed; what keeps a project from being made; and the one rule for a name. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { recipes as recipesOf, sizes as sizesOf } from '../../src/core/service/common/catalogue/wizard';
import {
  keptOf,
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
