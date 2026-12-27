/* The changes of a shared document (spec 102, data-model.md, research R5 and R8): a shared document is held as its
   objects, each with an id, and a change is the objects it adds or changes, whole, and the ids it removes; it travels
   as the lines those objects are written as, which are read back and checked, so that a guest sends nothing the
   document could not hold. A drawing of Scribbles is its objects as its file holds them; another kind says how its
   document is held as objects (forms.ts). The steps of each participant are kept at the host, and Undo of one takes
   back what that step changed and nothing another participant changed since. */
import type { Patch } from './protocol';
import type { Lines, Shared, SharedForm, SharedObject } from '../../platform/service/sharing';
import { drop } from '../../platform/drop';

export interface Change<O extends SharedObject = SharedObject> {
  set: O[];
  remove: string[];
}

const byId = <O extends SharedObject>(document: Shared<O>): Map<string, O> =>
  new Map(document.objects.map(object => [object.id, object]));

/* What changed from one document to another: an object is the same where it is written as the same line. */
export function changeOf<O extends SharedObject>(before: Shared<O>, after: Shared<O>, lines: Lines<O>): Change<O> {
  const was = byId(before);
  const now = byId(after);
  const set = after.objects.filter(object => {
    const earlier = was.get(object.id);
    return !earlier || lines.lineOf(earlier) !== lines.lineOf(object);
  });
  const remove = before.objects.filter(object => !now.has(object.id)).map(object => object.id);
  return { set, remove };
}
export const isEmpty = (change: Change<SharedObject>): boolean => !change.set.length && !change.remove.length;

/* A document with a change applied: each object of set takes the place of the one of its id, or comes last where it is
   new, and each id of remove is gone. Nothing else changes, but what the kind settles. */
export function applied<O extends SharedObject, D extends Shared<O>>(
  document: D,
  change: Change<O>,
  lines: Lines<O>,
): D {
  const setting = new Map(change.set.map(object => [object.id, object]));
  const removing = new Set(change.remove);
  const objects: O[] = [];
  for (const object of document.objects) {
    if (removing.has(object.id)) {
      continue;
    }
    const next = setting.get(object.id);
    objects.push(next ?? object);
    setting.delete(object.id);
  }
  for (const object of setting.values()) {
    if (!removing.has(object.id)) {
      objects.push(object);
    }
  }
  const next = { ...document, objects };
  return lines.settled ? { ...next, objects: lines.settled(next).objects } : next;
}

/* What a page changed of an object, on the object as another left it meanwhile: each of its values the page changed is as
   the page has it, and each other as it is now. */
function carried<O extends SharedObject>(now: O, before: O, object: O): O {
  const [was, mine] = [before, object] as unknown as ReadonlyArray<Record<string, unknown>>;
  const next = { ...now } as unknown as Record<string, unknown>;
  for (const key of new Set([...Object.keys(was), ...Object.keys(mine)])) {
    if (same(was[key], mine[key])) {
      continue;
    }
    if (mine[key] === undefined) {
      drop(next, key);
    } else {
      next[key] = mine[key];
    }
  }
  return next as unknown as O;
}

/* What a page changed, from the document it changed (base) to what it made of it (after), as a change of the document as
   it is by now, which another may have changed since: nothing the other added is taken away, and an object the other took
   away stays gone. A kind that merges is sent what it merges from. */
export function changeSince<O extends SharedObject>(
  now: Shared<O>,
  base: Shared<O>,
  after: Shared<O>,
  lines: Lines<O>,
): Change<O> {
  const change = changeOf(base, after, lines);
  if (lines.merged) {
    return sentChange(change, base, lines);
  }
  const was = byId(base);
  const held = byId(now);
  return {
    ...change,
    set: change.set.flatMap(object => {
      const before = was.get(object.id);
      const current = held.get(object.id);
      if (!before) {
        return [object];
      }
      if (!current) {
        return [];
      }
      return [lines.lineOf(before) === lines.lineOf(current) ? object : carried(current, before, object)];
    }),
  };
}

/* The document a page made of an earlier one (from), with what changed since kept beside it: from is what the page
   changed, now the document as it is, and after what the page made. */
export function mergedDocument(form: SharedForm, from: unknown, now: unknown, after: unknown): unknown {
  const { lines } = form;
  const held = form.sharedOf(now);
  const base = form.sharedOf(from, held);
  const change = changeSince(held, base, form.sharedOf(after, base), lines);
  return form.docOf(applied(held, mergedChange(held, change, lines), lines));
}

/* a change as a participant sends it: each object with what the kind keeps of it as it was before */
export function sentChange<O extends SharedObject>(change: Change<O>, before: Shared<O>, lines: Lines<O>): Change<O> {
  const sent = lines.sent;
  if (!sent) {
    return change;
  }
  const was = byId(before);
  return { ...change, set: change.set.map(object => sent(object, was.get(object.id))) };
}
/* a change as the host carries it out on its document: each object merged with the one it holds, where the kind
   merges */
export function mergedChange<O extends SharedObject>(
  document: Shared<O>,
  change: Change<O>,
  lines: Lines<O>,
): Change<O> {
  const merged = lines.merged;
  if (!merged) {
    return change;
  }
  const held = byId(document);
  return {
    ...change,
    set: change.set.map(object => {
      const now = held.get(object.id);
      return now ? merged(now, object) : merged(object, object);
    }),
  };
}

/* a change as it travels */
export const patchOf = <O extends SharedObject>(change: Change<O>, label: string, lines: Lines<O>): Patch => ({
  set: change.set.map(object => lines.lineOf(object)),
  remove: [...change.remove],
  label,
});
/* The change a patch holds, or what is wrong with it: a line that is not one the document holds, or an id twice. */
export function changeFrom<O extends SharedObject>(patch: Patch, lines: Lines<O>): Change<O> | { wrong: string } {
  const set: O[] = [];
  const ids = new Set<string>();
  for (const line of patch.set) {
    const object = lines.objectOf(line);
    if (!object) {
      return { wrong: 'An object of the change is not one the document can hold.' };
    }
    if (ids.has(object.id)) {
      return { wrong: `The object "${object.id}" is in the change twice.` };
    }
    ids.add(object.id);
    set.push(object);
  }
  for (const id of patch.remove) {
    if (ids.has(id)) {
      return { wrong: `The object "${id}" is both changed and removed.` };
    }
  }
  return { set, remove: [...new Set(patch.remove)] };
}

/* ---- the steps of each participant, and Undo of one's own --------------------------------------------------- */

/* how many steps of a participant are kept to be taken back, as the program keeps fifty commands */
export const KEPT_STEPS = 50;

interface Step {
  label: string;
  /* each object the step touched, as it was before and after; absent where it was not there */
  before: Map<string, SharedObject | undefined>;
  after: Map<string, SharedObject | undefined>;
  undone: boolean;
}

/* what Undo or Redo comes to: a change to carry out with its label, or why nothing changes */
export type Taken = { change: Change; label: string } | { refused: string };

const same = (a: unknown, b: unknown): boolean => JSON.stringify(a) === JSON.stringify(b);

/* The object with each property that is still as `from` left it put back to what `to` has; a property that another
   changed since stays as it is. The id and the type are never touched. */
function restored(now: SharedObject, from: SharedObject, to: SharedObject): SharedObject {
  const next: Record<string, unknown> = { ...now };
  const keys = new Set([...Object.keys(from), ...Object.keys(to)]);
  for (const key of keys) {
    if (key === 'id' || key === 'type') {
      continue;
    }
    const [was, will] = [
      (from as unknown as Record<string, unknown>)[key],
      (to as unknown as Record<string, unknown>)[key],
    ];
    if (!same(next[key], was)) {
      continue;
    }
    if (will === undefined) {
      drop(next, key);
    } else {
      next[key] = will;
    }
  }
  return next as unknown as SharedObject;
}

/* The change that takes a document from what a step left (from) to what was before it (to), object by object; or,
   where an object the step changed or added is gone and the step did not remove it, why it cannot. who names whoever
   removed it, where it is known. */
function reversal(
  document: Shared,
  from: Map<string, SharedObject | undefined>,
  to: Map<string, SharedObject | undefined>,
  gone: (id: string) => string,
  lines: Lines,
): Change | { refused: string } {
  const now = byId(document);
  const change: Change = { set: [], remove: [] };
  for (const [id, left] of from) {
    const wanted = to.get(id);
    const current = now.get(id);
    if (left === undefined) {
      /* the step removed it: it comes back, unless something of that id is there again */
      if (wanted && !current) {
        change.set.push(wanted);
      }
      continue;
    }
    if (!current) {
      return { refused: gone(id) };
    }
    if (wanted === undefined) {
      change.remove.push(id);
    } else {
      /* a kind that merges takes its own change back as a change of what is there now, so that what another
         changed in the same object since is kept (a block of a text, spec 107 FR-038) */
      const next =
        lines.sent && lines.merged ? lines.merged(current, lines.sent(wanted, left)) : restored(current, left, wanted);
      if (lines.lineOf(next) !== lines.lineOf(current)) {
        change.set.push(next);
      }
    }
  }
  return change;
}

/* The steps of the participants of one collaboration, each its own. */
export class Steps {
  private readonly of = new Map<string, Step[]>();
  /* who removed an object last, so that an Undo that cannot be done says who */
  private readonly removedBy = new Map<string, string>();

  private readonly nameOf: (participant: string) => string;
  private readonly lines: Lines;

  constructor(nameOf: (participant: string) => string, lines: Lines) {
    this.nameOf = nameOf;
    this.lines = lines;
  }

  private list(participant: string): Step[] {
    let steps = this.of.get(participant);
    if (!steps) {
      this.of.set(participant, (steps = []));
    }
    return steps;
  }

  /* A participant carried out a change on a drawing: it is that participant's next step, and the steps that
     participant took back can no longer be done again. */
  did(participant: string, label: string, document: Shared, change: Change): void {
    if (isEmpty(change)) {
      return;
    }
    const was = byId(document);
    const step: Step = { label, before: new Map(), after: new Map(), undone: false };
    for (const object of change.set) {
      step.before.set(object.id, was.get(object.id));
      step.after.set(object.id, object);
    }
    for (const id of change.remove) {
      if (!was.has(id)) {
        continue;
      }
      step.before.set(id, was.get(id));
      step.after.set(id, undefined);
      this.removedBy.set(id, participant);
    }
    const steps = this.list(participant);
    while (steps.at(-1)?.undone) {
      steps.pop();
    }
    steps.push(step);
    while (steps.length > KEPT_STEPS) {
      steps.shift();
    }
  }

  /* A change another made that is no step of anyone, as one from outside the IDE: who removed what is still known. */
  removedOutside(ids: readonly string[]): void {
    for (const id of ids) {
      this.removedBy.delete(id);
    }
  }

  private readonly gone = (id: string): string => {
    const who = this.removedBy.get(id);
    return who ? `The object was deleted by ${this.nameOf(who)}.` : 'The object is no longer in the document.';
  };

  /* the labels of a participant's next Undo and Redo, empty where there is none */
  labels(participant: string): { undo: string; redo: string } {
    const steps = this.list(participant);
    return {
      undo: [...steps].reverse().find(step => !step.undone)?.label ?? '',
      redo: steps.find(step => step.undone)?.label ?? '',
    };
  }

  /* Takes back a participant's own last step, on the drawing as it is now. One that cannot be taken back is set
     aside, so that the next Undo goes to the one before it, and says why. */
  undo(participant: string, document: Shared): Taken {
    const steps = this.list(participant);
    let at = steps.length - 1;
    while (at >= 0 && steps[at].undone) {
      at--;
    }
    if (at < 0) {
      return { refused: 'There is nothing to undo.' };
    }
    const step = steps[at];
    const change = reversal(document, step.after, step.before, this.gone, this.lines);
    if ('refused' in change) {
      steps.splice(at, 1);
      return change;
    }
    step.undone = true;
    for (const id of change.remove) {
      this.removedBy.set(id, participant);
    }
    return { change, label: step.label };
  }

  /* Does again a participant's own step that was taken back last. */
  redo(participant: string, document: Shared): Taken {
    const steps = this.list(participant);
    const at = steps.findIndex(step => step.undone);
    if (at < 0) {
      return { refused: 'There is nothing to redo.' };
    }
    const step = steps[at];
    const change = reversal(document, step.before, step.after, this.gone, this.lines);
    if ('refused' in change) {
      steps.splice(at);
      return change;
    }
    step.undone = false;
    for (const id of change.remove) {
      this.removedBy.set(id, participant);
    }
    return { change, label: step.label };
  }

  /* forgets a participant's steps, as when it leaves */
  forget(participant: string): void {
    this.of.delete(participant);
  }
}
