/* What the tools bring to the New Project wizard (etalii.adp spec 110, FR-005): the recipes are made from the
   disk/wizard.ts of the tools in the build, and what they make is whole. */
import { present } from '../../src/core/platform/present';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  areas as areasOf,
  questions as questionsOf,
  recipes as recipesOf,
  tools as toolsOf,
} from '../../src/core/service/common/catalogue/wizard';
import { userTools } from '../../src/core/loader/set';
import { GROUP } from '../../src/core/loader/system';

const AREAS = areasOf();
const QUESTIONS = questionsOf();
const RECIPES = recipesOf();

type Element = { kind?: string; accepts?: string[]; children?: Element[] };
/* the user portal's kinds and what its tools bring the New Project wizard */
const { kinds: KINDS, wizard: WIZARD } = userTools();
const kinds = new Set<string>([...KINDS.map(kind => kind.name), GROUP]);
/* what can be chosen: the options of the questions, and the option that keeps each tool (etalii.adp spec 127) */
const options = new Set([
  ...QUESTIONS.flatMap(question => (question.options ?? []).map(option => present(option.id, 'option.id'))),
  ...toolsOf().map(tool => present(tool.option, 'tool.option')),
]);

test('every recipe names only kinds of the build and needs only options that are offered', () => {
  assert.ok(RECIPES.length > 60, 'fewer recipes than there are');
  const walk = (elements: Element[], of: string): void => {
    for (const element of elements) {
      assert.ok(
        kinds.has(present(element.kind, 'element.kind')),
        `${of} makes a ${element.kind}, which no tool here is of`,
      );
      for (const kind of element.accepts ?? []) {
        assert.ok(kinds.has(kind), `${of} takes ${kind}`);
      }
      walk(element.children ?? [], of);
    }
  };
  for (const recipe of RECIPES) {
    walk((recipe.elements ?? []) as Element[], `the recipe ${recipe.id}`);
    for (const need of recipe.needs ?? []) {
      assert.ok(options.has(need), `${recipe.id} needs ${need}, which is not offered`);
    }
    assert.ok(
      AREAS.some(area => area.name === recipe.area),
      `${recipe.id} goes in ${recipe.area}, no area`,
    );
  }
  assert.equal(new Set(RECIPES.map(recipe => recipe.id)).size, RECIPES.length, 'two recipes have one id');
});

test('the options and recipes of a technology are brought by the tools, each in its own order', () => {
  const brought = WIZARD.flatMap(part => part.options ?? []);
  for (const option of brought) {
    assert.ok(
      QUESTIONS.find(question => question.id === option.question)?.options?.some(one => one.id === option.id),
      `${option.id} is brought for ${option.question} and not asked`,
    );
  }
  const languages = WIZARD.flatMap(part => part.languages ?? []);
  assert.deepEqual(
    present(
      present(
        QUESTIONS.find(question => question.id === 'language'),
        'the one asked of QUESTIONS',
      ).options,
      'its options',
    ).map(option => option.id),
    [...languages].sort((a, b) => a.at - b.at).map(language => language.id),
  );
  for (const language of languages) {
    assert.ok(
      RECIPES.some(recipe => recipe.id === `console-${language.id}`),
      `${language.id} has no console recipe`,
    );
  }
});
