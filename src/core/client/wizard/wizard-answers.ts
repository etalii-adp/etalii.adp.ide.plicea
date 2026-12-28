/* What the New Project wizard has been told, as one plain value, and what is made of it (etalii.adp spec 125): the
   request a project is made with, what the wizard says would be made, and what stops it. The answers are whole from the
   moment it is said what is being built: what is usual for that kind is in them, so a project can be made on any step
   and is the one that walking every step and changing nothing makes. Nothing here draws or keeps anything. */
import type { Answers } from './choices';
import { SOFTWARE } from '../../platform/kind/wizard';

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
