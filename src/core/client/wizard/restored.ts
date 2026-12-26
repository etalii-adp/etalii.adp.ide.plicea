/* What the wizard remembers of the last time, as far as it still holds. */
import {
  type AnswerExample,
  type AnswerRecipe,
  type AnswerSize,
  type Answers,
  noAnswers,
  offeredOf,
  started,
} from './choices';
import type { KeptRemote, KeptStart, Last, LastOfKind, Left } from './wizard-answers';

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
