/* What was answered in the wizard so far, and what follows from it. */
import { fits, projectNameRefusal } from '../../storage/rules/names-and-paths';
import { plural } from '../../storage/text';
import { SOFTWARE } from '../../platform/kind/wizard';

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
  /* the fields of work it is for, in the order they were chosen (etalii.adp spec 127); a kind of solution is of the
     field of software, and a copy of an example or an empty project is of none */
  fields: string[];
  /* the choices that are made, and those of them and of the others that a person switched themselves, in either
     direction: what was only usual goes with its kind of solution, what a person switched stays */
  options: Set<string>;
  touched: Set<string>;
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
  fields: [],
  options: new Set(),
  touched: new Set(),
  aside: new Set(),
  workspace,
  path: '',
  branch: 'main',
});

/* whether it was said what is being built */
export const started = (answers: Answers): boolean =>
  !!answers.sizeId || !!answers.exampleId || answers.empty || answers.fields.length > 0;
/* whether there is a next step to go to: not for the field of software alone until its kind is said, since every step
   after the first asks about that kind */
export const goesOn = (answers: Answers): boolean =>
  !!answers.sizeId || !!answers.exampleId || answers.empty || answers.fields.some(field => field !== SOFTWARE);
/* whether the steps on technology, delivery and recipes ask nothing: of a copy of an example and of an empty project */
export const asksNoRecipes = (answers: Answers): boolean => !!answers.exampleId || answers.empty;

/* Another kind of solution starts from what is usual for it, and is no copy of an example. What a person switched
   themselves stays as they left it where the new kind is asked about it (asked), and a recipe they put aside stays
   aside where it is still offered. A name the wizard gave after an example goes with the example. */
export function startWithSize(
  answers: Answers,
  size: AnswerSize,
  asked: ReadonlySet<string> = new Set(),
  recipes: readonly AnswerRecipe[] = [],
  /* the choices that are no kind's: the tools of the other fields that are chosen, which stay as they are */
  stays: ReadonlySet<string> = new Set(),
): void {
  answers.sizeId = size.id;
  if (!answers.fields.includes(SOFTWARE)) {
    answers.fields.push(SOFTWARE);
  }
  answers.exampleId = '';
  answers.empty = false;
  if (answers.named === 'suggested') {
    answers.name = '';
    answers.named = 'typed';
  }
  const was = answers.options;
  answers.options = new Set([...size.suggests, ...[...was].filter(option => stays.has(option))]);
  answers.touched = new Set([...answers.touched].filter(option => asked.has(option) || stays.has(option)));
  for (const option of answers.touched) {
    if (was.has(option)) {
      answers.options.add(option);
    } else {
      answers.options.delete(option);
    }
  }
  const offered = new Set(offeredOf(answers, recipes).map(recipe => recipe.id));
  answers.aside = new Set([...answers.aside].filter(recipe => offered.has(recipe)));
}

/* A choice is switched by a person: in or out of what is chosen, and theirs from then on. */
export function switchOption(answers: Answers, option: string): void {
  if (!answers.options.delete(option)) {
    answers.options.add(option);
  }
  answers.touched.add(option);
}

/* An example in place of a kind of solution: the project is a copy of it, under a name of its own unless a person
   typed one. free gives a name no project has yet. The choices say nothing of a copy, and stay for the kind of solution
   that may be chosen after all. */
export function startWithExample(answers: Answers, example: AnswerExample, free: (wanted: string) => string): void {
  answers.exampleId = example.id;
  answers.sizeId = '';
  answers.empty = false;
  answers.fields = [];
  if (!answers.name.trim() || answers.named === 'suggested') {
    answers.name = free(example.name);
    answers.named = 'suggested';
  }
}

/* A project with nothing in it, in place of a kind or an example: the solution alone. The choices stay as for an
   example. */
export function startEmpty(answers: Answers): void {
  answers.empty = true;
  answers.sizeId = '';
  answers.exampleId = '';
  answers.fields = [];
  if (answers.named === 'suggested') {
    answers.name = '';
    answers.named = 'typed';
  }
}

/* The recipes the answers are offered, and those of them that are kept, in the order the wizard lists them. A project
   that is no software is offered the recipes of the tools that are kept: those of every size that a choice brings. */
export const offeredOf = <R extends AnswerRecipe>(answers: Answers, recipes: readonly R[]): R[] => {
  if (answers.sizeId) {
    return recipes.filter(recipe => fits(recipe, answers.sizeId, answers.options));
  }
  return answers.fields.length
    ? recipes.filter(recipe => !recipe.sizes.length && recipe.needs.length && fits(recipe, '', answers.options))
    : [];
};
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
  optionIds: answers.sizeId || answers.fields.length ? [...answers.options] : [],
  recipeIds: keptOf(answers, recipes).map(recipe => recipe.id),
  exampleId: answers.exampleId,
  remote,
  empty: answers.empty,
});

/* one thing that keeps a project from being made, and the step it is about */
export interface Stop {
  step: 'size' | 'name' | 'location' | 'repository';
  why: string;
}

/* What keeps Create Project from being offered, the first step's first: nothing said of what is built, a name that
   cannot be used, a location that holds a project already, a repository whose address is not whole. taken is the names
   of the projects that are there. */
export function stopsOf(answers: Answers, taken: readonly string[], repository: string, location = ''): Stop[] {
  const stops: Stop[] = [];
  if (!started(answers)) {
    stops.push({ step: 'size', why: 'Choose what the project is for.' });
  } else if (!answers.sizeId && answers.fields.length && !answers.options.size) {
    /* a field alone makes no project: software asks its kind, and another field a tool to start with */
    stops.push({
      step: 'size',
      why: answers.fields.every(field => field === SOFTWARE)
        ? 'Choose what kind of software it is.'
        : 'Keep a tool to start with.',
    });
  }
  const name = projectNameRefusal(answers.name, taken);
  if (name) {
    stops.push({ step: 'size', why: name });
  }
  if (location) {
    stops.push({ step: 'location', why: location });
  }
  if (repository) {
    stops.push({ step: 'repository', why: repository });
  }
  return stops;
}

/* the same folder, however it is written at its end and in its strokes */
const folder = (path: string): string => {
  let named = path.trim().replaceAll('\\', '/');
  while (named.endsWith('/')) {
    named = named.slice(0, -1);
  }
  return named;
};
/* Why a project cannot be made where it is asked to be: a listed project is kept there already. Nothing otherwise. */
export function locationRefusal(place: string, listed: ReadonlyArray<{ name: string; path: string }>): string {
  const held = place.trim() ? listed.find(project => folder(project.path) === folder(place)) : undefined;
  return held ? `${held.name} is kept in this folder already.` : '';
}

/* What the location holds already, as the summary says it with what happens there: nothing where the project gets a
   repository of its own. */
export function existingSays(existing: { folder: string; remotes: readonly unknown[] } | null): string {
  if (!existing?.folder) {
    return '';
  }
  return existing.remotes.length
    ? `Joins the repository at ${existing.folder}, and keeps its remotes`
    : `Joins the repository at ${existing.folder}`;
}

/* The step a refusal of the storage is about: where its repository goes, where it is kept, or its name. */
export function refusalStep(code: string, words: string, hasRemote: boolean): Stop['step'] {
  if (hasRemote && /address/i.test(words)) {
    return 'repository';
  }
  if (['not-empty', 'not-a-folder', 'outside', 'incomplete'].includes(code) && /folder|path/i.test(words)) {
    return 'location';
  }
  if (/branch/i.test(words)) {
    return 'location';
  }
  return 'name';
}

/* what a project of a kind of solution says of itself: how much the recipes that are kept make of it */
export const madeOf = (size: AnswerSize, items: number, recipes: number): string =>
  `${size.label} · ${plural(items, 'item')} from ${plural(recipes, 'recipe')}`;
