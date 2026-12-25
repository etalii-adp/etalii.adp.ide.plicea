/* What the New Project wizard has been told, as one plain value, and what is made of it (etalii.adp spec 125): the
   request a project is made with, what the wizard says would be made, and what stops it. The answers are whole from the
   moment it is said what is being built: what is usual for that kind is in them, so a project can be made on any step
   and is the one that walking every step and changing nothing makes. Nothing here draws or keeps anything. */
import { fits, projectNameRefusal } from '../../storage/rules';
import { plural } from '../../storage/text';
import { SOFTWARE } from '../../platform/kind';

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

/* Whether a name and what is said of it hold every typed word, in any order and case. Nothing typed matches all. */
export const matches = (sought: string, ...texts: readonly string[]): boolean => {
  const text = texts.join(' ').toLowerCase();
  return sought
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean)
    .every(word => text.includes(word));
};

export interface AnswerOption {
  readonly id: string;
  readonly label: string;
  readonly about: string;
}
export interface AnswerQuestion<O extends AnswerOption = AnswerOption> {
  readonly id: string;
  readonly options: readonly O[];
}
/* a question as a step shows it: the choices that show, whether as cards with what each is, and how many more there
   are to ask for */
export interface QuestionLine<Q, O> {
  readonly question: Q;
  readonly shown: readonly O[];
  readonly cards: boolean;
  readonly more: number;
}

/* The questions of a step as they show. A question is one line of what is chosen, what is usual for the kind and what
   the person changed, with the number of the others; an open one shows every choice as a card. Something typed leaves
   the choices that match, of every question, as cards, and no question without one. */
export function linesOf<O extends AnswerOption, Q extends AnswerQuestion<O>>(
  asked: readonly Q[],
  inSight: (optionId: string) => boolean,
  open: ReadonlySet<string>,
  sought: string,
): Array<QuestionLine<Q, O>> {
  if (sought.trim()) {
    return asked
      .map(question => ({
        question,
        shown: question.options.filter(option => matches(sought, option.label, option.about)),
        cards: true,
        more: 0,
      }))
      .filter(line => line.shown.length);
  }
  return asked.map(question => {
    const first = question.options.filter(option => inSight(option.id));
    const more = question.options.length - first.length;
    const cards = open.has(question.id);
    return { question, shown: cards ? question.options : first, cards, more };
  });
}

export interface AnswerArea {
  readonly name: string;
}
export interface ListedRecipe {
  readonly id: string;
  readonly name: string;
  readonly about: string;
  readonly area: string;
}
/* an area of recipes as the step shows it: how many of its recipes are kept and are offered, and the ones that show */
export interface AreaLine<A, R> {
  readonly area: A;
  readonly kept: number;
  readonly offered: number;
  readonly open: boolean;
  readonly shown: readonly R[];
}

/* The recipes that are offered, area by area. An open area shows its recipes; something typed leaves the recipes that
   match, of every area, and no area without one. */
export function areasOf<A extends AnswerArea, R extends ListedRecipe>(
  areas: readonly A[],
  offered: readonly R[],
  aside: ReadonlySet<string>,
  open: ReadonlySet<string>,
  sought: string,
): Array<AreaLine<A, R>> {
  const seeks = !!sought.trim();
  return areas
    .map(area => {
      const mine = offered.filter(recipe => recipe.area === area.name);
      const found = seeks ? mine.filter(recipe => matches(sought, recipe.name, recipe.about)) : mine;
      const shows = seeks || open.has(area.name);
      return {
        area,
        kept: mine.filter(recipe => !aside.has(recipe.id)).length,
        offered: mine.length,
        open: shows,
        shown: shows ? found : [],
        found: found.length,
      };
    })
    .filter(line => line.offered && (!seeks || line.found));
}

/* All recipes of one area in one act: put aside when every one was kept, and kept otherwise. */
export function keepArea(answers: Answers, offered: readonly ListedRecipe[], area: string): void {
  const mine = offered.filter(recipe => recipe.area === area);
  const all = mine.every(recipe => !answers.aside.has(recipe.id));
  for (const recipe of mine) {
    if (all) {
      answers.aside.add(recipe.id);
    } else {
      answers.aside.delete(recipe.id);
    }
  }
}

/* What the browser keeps of the wizard for a person (etalii.adp spec 125, contracts/kept-answers.md): the answers of a
   wizard that was left, and what the last project that was made remembers for the next. Here they are plain values and
   the rules they are read and written by; wizard-kept.ts keeps them. No address is in them, since an address can hold a
   user name, a password or a token. */
export const KEPT_VERSION = 3;
const KEPT_DAYS = 30;
/* where a repository goes: a hosting service by its id with the parts of its address, or another address, of which
   only that is kept */
export interface KeptRemote {
  host: string;
  fields: Record<string, string>;
}
/* what is being built: a kind of solution, a copy of an example, a project with nothing in it, or what the fields
   that are chosen bring (fields) */
export type KeptStart = { size: string } | { example: string } | { empty: true } | { fields: true };
export interface Left {
  at: string;
  step: number;
  name: string;
  named: 'typed' | 'suggested';
  start: KeptStart;
  /* the fields of work that were chosen */
  fields: string[];
  chosen: string[];
  touched: string[];
  aside: string[];
  workspace: string;
  path: string;
  branch: string;
  remote?: KeptRemote;
}
export interface LastOfKind {
  chosen: string[];
  aside: string[];
}
export interface Last {
  remote?: KeptRemote;
  workspace: string;
  branch: string;
  /* the fields of work the last project was for */
  fields: string[];
  kinds: Record<string, LastOfKind>;
}
export interface KeptEntry {
  version: typeof KEPT_VERSION;
  left?: Left;
  last?: Last;
}

/* a part of an address as a hosting service asks it, an owner or a project: letters, digits, spaces and . _ - /, and
   so nothing with the : or @ that a user name, a password or a token is written with */
const isPart = (value: unknown): value is string => typeof value === 'string' && /^[\w.\-/ ]{0,200}$/.test(value);
const isText = (value: unknown): value is string => typeof value === 'string' && value.length <= 1000;
const isTexts = (value: unknown): value is string[] => Array.isArray(value) && value.every(isText);
const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
const only = (value: Record<string, unknown>, ...names: string[]): boolean =>
  Object.keys(value).every(name => names.includes(name));

/* Where a repository goes, as it is kept: nothing for no remote; for another address only that it was chosen; for a
   hosting service the parts it asks, without the name of the repository, which is the project's, and without a part
   that is no plain part of an address. */
export function keptRemote(host: string, fields: Readonly<Record<string, string>>): KeptRemote | undefined {
  if (host === 'none' || !host) {
    return undefined;
  }
  if (host === 'other') {
    return { host, fields: {} };
  }
  return {
    host,
    fields: Object.fromEntries(Object.entries(fields).filter(([name, value]) => name !== 'name' && isPart(value))),
  };
}
const isRemote = (value: unknown): value is KeptRemote =>
  isRecord(value) &&
  only(value, 'host', 'fields') &&
  isPart(value.host) &&
  isRecord(value.fields) &&
  Object.values(value.fields).every(isPart) &&
  (value.host !== 'other' || !Object.keys(value.fields).length);
const isStart = (value: unknown): value is KeptStart =>
  isRecord(value) &&
  Object.keys(value).length === 1 &&
  ((isText(value.size) && !!value.size) ||
    (isText(value.example) && !!value.example) ||
    value.empty === true ||
    value.fields === true);
const isLeft = (value: unknown): value is Left =>
  isRecord(value) &&
  only(
    value,
    'at',
    'step',
    'name',
    'named',
    'start',
    'fields',
    'chosen',
    'touched',
    'aside',
    'workspace',
    'path',
    'branch',
    'remote',
  ) &&
  isText(value.at) &&
  !Number.isNaN(Date.parse(value.at)) &&
  Number.isInteger(value.step) &&
  isText(value.name) &&
  (value.named === 'typed' || value.named === 'suggested') &&
  isStart(value.start) &&
  isTexts(value.fields) &&
  isTexts(value.chosen) &&
  isTexts(value.touched) &&
  isTexts(value.aside) &&
  isText(value.workspace) &&
  isText(value.path) &&
  isText(value.branch) &&
  (value.remote === undefined || isRemote(value.remote));
const isLast = (value: unknown): value is Last =>
  isRecord(value) &&
  only(value, 'remote', 'workspace', 'branch', 'fields', 'kinds') &&
  (value.remote === undefined || isRemote(value.remote)) &&
  isText(value.workspace) &&
  isText(value.branch) &&
  isTexts(value.fields) &&
  isRecord(value.kinds) &&
  Object.values(value.kinds).every(
    kind => isRecord(kind) && only(kind, 'chosen', 'aside') && isTexts(kind.chosen) && isTexts(kind.aside),
  );

/* What is kept, read with suspicion: nothing where it is no JSON, of another version or of another shape, which is
   where anything that is not of the contract is, an address among it. Answers that were left more than 30 days before
   now are not in it. */
export function entryOf(text: string, now: Date): KeptEntry | undefined {
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    return undefined;
  }
  /* what was kept before the fields of work (version 1) is read as it would be kept now: a kind of solution was of
     the field of software, and nothing else was of a field */
  if (isRecord(value) && value.version === 1) {
    if (isRecord(value.left)) {
      value.left = {
        ...value.left,
        fields: isRecord(value.left.start) && 'size' in value.left.start ? [SOFTWARE] : [],
      };
    }
    if (isRecord(value.last)) {
      value.last = { ...value.last, fields: [] };
    }
    value.version = 2;
  }
  /* what was kept before the step of the tools (version 2) was left at a step that is now one further */
  if (isRecord(value) && value.version === 2) {
    if (isRecord(value.left) && typeof value.left.step === 'number' && value.left.step > 0) {
      value.left = { ...value.left, step: value.left.step + 1 };
    }
    value.version = KEPT_VERSION;
  }
  if (
    !isRecord(value) ||
    value.version !== KEPT_VERSION ||
    !only(value, 'version', 'left', 'last') ||
    (value.left !== undefined && !isLeft(value.left)) ||
    (value.last !== undefined && !isLast(value.last))
  ) {
    return undefined;
  }
  const entry: KeptEntry = { version: KEPT_VERSION };
  const age = value.left ? now.getTime() - Date.parse(value.left.at) : 0;
  if (value.left && age <= KEPT_DAYS * 24 * 60 * 60 * 1000) {
    entry.left = value.left;
  }
  if (value.last) {
    entry.last = value.last;
  }
  return entry;
}

/* The answers of a wizard that is left, at the step it was at: nothing where it was not said what is being built. */
export function leftOf(answers: Answers, step: number, remote: KeptRemote | undefined, at: Date): Left | undefined {
  if (!started(answers)) {
    return undefined;
  }
  let start: KeptStart = { fields: true };
  if (answers.sizeId) {
    start = { size: answers.sizeId };
  } else if (answers.exampleId) {
    start = { example: answers.exampleId };
  } else if (answers.empty) {
    start = { empty: true };
  }
  return {
    at: at.toISOString(),
    step,
    name: answers.name,
    named: answers.named,
    start,
    fields: [...answers.fields],
    chosen: [...answers.options],
    touched: [...answers.touched],
    aside: [...answers.aside],
    workspace: answers.workspace,
    path: answers.path,
    branch: answers.branch,
    ...(remote ? { remote } : {}),
  };
}

/* what is offered now, which what was kept is held against */
export interface Offer {
  readonly sizes: readonly AnswerSize[];
  readonly examples: readonly AnswerExample[];
  /* the choices a kind of solution is asked about */
  readonly asked: (sizeId: string) => ReadonlySet<string>;
  /* the fields of work, and the choices that keep the tools of some of them */
  readonly fields: readonly string[];
  readonly toolsOf: (fields: readonly string[]) => ReadonlySet<string>;
  readonly recipes: readonly AnswerRecipe[];
  readonly workspaces: readonly string[];
  readonly services: readonly string[];
  /* how many steps the wizard has */
  readonly steps: number;
}
export interface Restored {
  answers: Answers;
  step: number;
  remote: KeptRemote | undefined;
  /* how many things that were kept are no longer offered, and were left out */
  gone: number;
}

const remoteNow = (remote: KeptRemote | undefined, offer: Offer): { remote: KeptRemote | undefined; gone: number } => {
  if (!remote || remote.host === 'other' || offer.services.includes(remote.host)) {
    return { remote, gone: 0 };
  }
  return { remote: undefined, gone: 1 };
};

/* The answers that were left, as they can be gone on with now. A choice, a recipe, a workspace or a hosting service
   that is no longer offered is left out and counted. Nothing where the kind of solution or the example itself is gone:
   there is nothing to go on with. */
export function restored(left: Left, offer: Offer): Restored | undefined {
  const size =
    'size' in left.start ? offer.sizes.find(one => 'size' in left.start && one.id === left.start.size) : undefined;
  const example =
    'example' in left.start
      ? offer.examples.find(one => 'example' in left.start && one.id === left.start.example)
      : undefined;
  if (('size' in left.start && !size) || ('example' in left.start && !example)) {
    return undefined;
  }
  let gone = 0;
  const here = offer.workspaces.includes(left.workspace);
  if (!here && left.workspace) {
    gone++;
  }
  const answers = noAnswers(here ? left.workspace : (offer.workspaces[0] ?? ''));
  answers.name = left.name;
  answers.named = left.named;
  answers.path = left.path;
  answers.branch = left.branch || 'main';
  answers.empty = 'empty' in left.start;
  answers.exampleId = example?.id ?? '';
  if (size || 'fields' in left.start) {
    answers.fields = left.fields.filter(field => offer.fields.includes(field));
    gone += left.fields.length - answers.fields.length;
    /* nothing to go on with where none of its fields is offered any more */
    if (!size && !answers.fields.length) {
      return undefined;
    }
    answers.sizeId = size?.id ?? '';
    const asked = new Set([...(size ? offer.asked(size.id) : []), ...offer.toolsOf(answers.fields)]);
    answers.options = new Set(left.chosen.filter(option => asked.has(option)));
    answers.touched = new Set(left.touched.filter(option => asked.has(option)));
    gone += left.chosen.length - answers.options.size;
    const known = new Set(offer.recipes.map(recipe => recipe.id));
    const offered = new Set(offeredOf(answers, offer.recipes).map(recipe => recipe.id));
    answers.aside = new Set(left.aside.filter(recipe => offered.has(recipe)));
    gone += left.aside.filter(recipe => !known.has(recipe)).length;
  }
  const remote = remoteNow(left.remote, offer);
  return {
    answers,
    step: Math.min(Math.max(left.step, 0), offer.steps - 1),
    remote: remote.remote,
    gone: gone + remote.gone,
  };
}

/* What a project that was made remembers for the next: where its repository went when that is a hosting service, its
   workspace and branch, and for a kind of solution its choices and the recipes put aside. A copy of an example and an
   empty project remember no choices. */
export function remembered(
  last: Last | undefined,
  answers: Answers,
  recipes: readonly AnswerRecipe[],
  remote: KeptRemote | undefined,
): Last {
  const kinds = { ...last?.kinds };
  if (answers.sizeId) {
    const offered = new Set(offeredOf(answers, recipes).map(recipe => recipe.id));
    kinds[answers.sizeId] = {
      chosen: [...answers.options],
      aside: [...answers.aside].filter(recipe => offered.has(recipe)),
    };
  }
  return {
    ...(remote && remote.host !== 'other' ? { remote } : {}),
    workspace: answers.workspace,
    branch: answers.branch,
    fields: answers.fields.length ? [...answers.fields] : (last?.fields ?? []),
    kinds,
  };
}

/* What is remembered and still offered, to fill in for the next project. */
export function rememberedNow(
  last: Last,
  offer: Offer,
): { workspace: string; branch: string; remote: KeptRemote | undefined; fields: string[] } {
  return {
    fields: last.fields.filter(field => offer.fields.includes(field)),
    workspace: offer.workspaces.includes(last.workspace) ? last.workspace : '',
    branch: last.branch,
    remote: remoteNow(last.remote, offer).remote,
  };
}

/* The choices of the last project of the kind that is chosen, in place of the usual ones ("As last time"): those of
   them the kind is still asked about, each a person's own from then on where it is not what is usual. Says how many
   are no longer offered. */
export function asLastTime(
  answers: Answers,
  kind: LastOfKind,
  size: AnswerSize,
  asked: ReadonlySet<string>,
  recipes: readonly AnswerRecipe[],
): number {
  const usual = new Set(size.suggests);
  answers.options = new Set(kind.chosen.filter(option => asked.has(option)));
  answers.touched = new Set([...asked].filter(option => answers.options.has(option) !== usual.has(option)));
  const known = new Set(recipes.map(recipe => recipe.id));
  const offered = new Set(offeredOf(answers, recipes).map(recipe => recipe.id));
  answers.aside = new Set(kind.aside.filter(recipe => offered.has(recipe)));
  return kind.chosen.length - answers.options.size + kind.aside.filter(recipe => !known.has(recipe)).length;
}
/* whether the answers are those of the last project of their kind */
export const isAsLastTime = (answers: Answers, kind: LastOfKind, asked: ReadonlySet<string>): boolean => {
  const then = kind.chosen.filter(option => asked.has(option));
  return then.length === answers.options.size && then.every(option => answers.options.has(option));
};
