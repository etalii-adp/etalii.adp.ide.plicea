/* What the New Project wizard has been told, as one plain value, and what is made of it (etalii.adp spec 125): the
   request a project is made with, what the wizard says would be made, and what stops it. The answers are whole from the
   moment it is said what is being built: what is usual for that kind is in them, so a project can be made on any step
   and is the one that walking every step and changing nothing makes. Nothing here draws or keeps anything. */
import { fits, projectNameRefusal } from '../../storage/rules';
import { plural } from '../../storage/text';

/* what the wizard reads of a kind of solution, a question and a recipe */
export interface AnswerSize {
  readonly id: string;
  readonly label: string;
  readonly suggests: readonly string[];
}
export interface AnswerRecipe {
  readonly id: string;
  readonly count: number;
  readonly sizes: readonly string[];
  readonly needs: readonly string[];
}
export interface AnswerExample {
  readonly id: string;
  readonly name: string;
  readonly summary: string;
  readonly branch: string;
}

export interface Answers {
  name: string;
  /* suggested: the wizard gave the name itself, after an example, and may give another; typed: a person's own */
  named: 'typed' | 'suggested';
  /* what is being built: a kind of solution, a copy of an example, or a project with nothing in it; at most one of
     the three */
  sizeId: string;
  exampleId: string;
  empty: boolean;
  /* the choices that are made */
  options: Set<string>;
  /* every recipe that is offered is kept, but the ones that were put aside */
  aside: Set<string>;
  /* the workspace it is made in where no location is typed */
  workspace: string;
  path: string;
  branch: string;
}

export const noAnswers = (workspace = ''): Answers => ({
  name: '',
  named: 'typed',
  sizeId: '',
  exampleId: '',
  empty: false,
  options: new Set(),
  aside: new Set(),
  workspace,
  path: '',
  branch: 'main',
});

/* whether it was said what is being built */
export const started = (answers: Answers): boolean => !!answers.sizeId || !!answers.exampleId || answers.empty;
/* whether the steps on technology, delivery and recipes ask nothing: of a copy of an example and of an empty project */
export const asksNoRecipes = (answers: Answers): boolean => !!answers.exampleId || answers.empty;

/* Another kind of solution starts from what is usual for it, and is no copy of an example. A name the wizard gave
   after an example goes with the example. */
export function startWithSize(answers: Answers, size: AnswerSize): void {
  answers.sizeId = size.id;
  answers.exampleId = '';
  answers.empty = false;
  if (answers.named === 'suggested') {
    answers.name = '';
    answers.named = 'typed';
  }
  answers.options = new Set(size.suggests);
  answers.aside = new Set();
}

/* An example in place of a kind of solution: the project is a copy of it, under a name of its own unless a person
   typed one. free gives a name no project has yet. */
export function startWithExample(answers: Answers, example: AnswerExample, free: (wanted: string) => string): void {
  answers.exampleId = example.id;
  answers.sizeId = '';
  answers.empty = false;
  answers.options = new Set();
  answers.aside = new Set();
  if (!answers.name.trim() || answers.named === 'suggested') {
    answers.name = free(example.name);
    answers.named = 'suggested';
  }
}

/* A project with nothing in it, in place of a kind or an example: the solution alone. */
export function startEmpty(answers: Answers): void {
  answers.empty = true;
  answers.sizeId = '';
  answers.exampleId = '';
  if (answers.named === 'suggested') {
    answers.name = '';
    answers.named = 'typed';
  }
  answers.options = new Set();
  answers.aside = new Set();
}

/* the recipes the answers are offered, and those of them that are kept, in the order the wizard lists them */
export const offeredOf = <R extends AnswerRecipe>(answers: Answers, recipes: readonly R[]): R[] =>
  answers.sizeId ? recipes.filter(recipe => fits(recipe, answers.sizeId, answers.options)) : [];
export const keptOf = <R extends AnswerRecipe>(answers: Answers, recipes: readonly R[]): R[] =>
  offeredOf(answers, recipes).filter(recipe => !answers.aside.has(recipe.id));

/* What the storage is asked to make: the same whichever step the person is at. remote is the address the repository
   goes to, or nothing. */
export const requestOf = (
  answers: Answers,
  recipes: readonly AnswerRecipe[],
  remote: string,
): {
  name: string;
  path: string;
  branch: string;
  workspaceId: string;
  sizeId: string;
  optionIds: string[];
  recipeIds: string[];
  exampleId: string;
  remote: string;
  empty: boolean;
} => ({
  name: answers.name,
  path: answers.path,
  branch: answers.branch,
  workspaceId: answers.workspace,
  sizeId: answers.sizeId,
  optionIds: [...answers.options],
  recipeIds: keptOf(answers, recipes).map(recipe => recipe.id),
  exampleId: answers.exampleId,
  remote,
  empty: answers.empty,
});

/* one thing that keeps a project from being made, and the step it is about */
export interface Stop {
  step: 'size' | 'name' | 'repository';
  why: string;
}

/* What keeps Create Project from being offered, the first step's first: nothing said of what is built, a name that
   cannot be used, a repository whose address is not whole. taken is the names of the projects that are there. */
export function stopsOf(answers: Answers, taken: readonly string[], repository: string): Stop[] {
  const stops: Stop[] = [];
  if (!started(answers)) {
    stops.push({ step: 'size', why: 'Choose what you are building.' });
  }
  const name = projectNameRefusal(answers.name, taken);
  if (name) {
    stops.push({ step: 'size', why: name });
  }
  if (repository) {
    stops.push({ step: 'repository', why: repository });
  }
  return stops;
}

/* what a project of a kind of solution says of itself: how much the recipes that are kept make of it */
export const madeOf = (size: AnswerSize, items: number, recipes: number): string =>
  `${size.label} · ${plural(items, 'item')} from ${plural(recipes, 'recipe')}`;
