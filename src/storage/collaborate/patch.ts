/* The changes of a shared drawing (spec 102, data-model.md, research R5 and R8): a change is the objects it adds or
   changes, whole, and the ids it removes; it travels as the lines a file holds those objects in, which are read back
   as a file's lines are, so that a guest sends nothing a file could not hold. The steps of each participant are kept
   at the host, and Undo of one takes back what that step changed and nothing another participant changed since. */
import { lineOfObject, objectOfLine } from '../disk/scribbles';
import type { ScribblesDocument, ScribblesObject } from '../documents';
import type { Patch } from './protocol';

export interface Change {
  set: ScribblesObject[];
  remove: string[];
}

const byId = (document: ScribblesDocument): Map<string, ScribblesObject> =>
  new Map(document.objects.map(object => [object.id, object]));

/* What changed from one drawing to another: an object is the same where it is written as the same line. */
export function changeOf(before: ScribblesDocument, after: ScribblesDocument): Change {
  const was = byId(before);
  const now = byId(after);
  const set = after.objects.filter(object => {
    const earlier = was.get(object.id);
    return !earlier || lineOfObject(earlier) !== lineOfObject(object);
  });
  const remove = before.objects.filter(object => !now.has(object.id)).map(object => object.id);
  return { set, remove };
}
export const isEmpty = (change: Change): boolean => !change.set.length && !change.remove.length;

/* A drawing with a change applied: each object of set takes the place of the one of its id, or comes last where it is
   new, and each id of remove is gone. Nothing else changes. */
export function applied(document: ScribblesDocument, change: Change): ScribblesDocument {
  const setting = new Map(change.set.map(object => [object.id, object]));
  const removing = new Set(change.remove);
  const objects: ScribblesObject[] = [];
  for (const object of document.objects) {
    if (removing.has(object.id)) continue;
    const next = setting.get(object.id);
    objects.push(next ?? object);
    setting.delete(object.id);
  }
  for (const object of setting.values()) if (!removing.has(object.id)) objects.push(object);
  return { ...document, objects };
}

/* a change as it travels */
export const patchOf = (change: Change, label: string): Patch => ({
  set: change.set.map(lineOfObject),
  remove: [...change.remove],
  label,
});
/* The change a patch holds, or what is wrong with it: a line that is not one a file holds, or an id twice. */
export function changeFrom(patch: Patch): Change | { wrong: string } {
  const set: ScribblesObject[] = [];
  const ids = new Set<string>();
  for (const line of patch.set) {
    const object = objectOfLine(line);
    if (!object) return { wrong: 'An object of the change is not one a drawing can hold.' };
    if (ids.has(object.id)) return { wrong: `The object "${object.id}" is in the change twice.` };
    ids.add(object.id);
    set.push(object);
  }
  for (const id of patch.remove) if (ids.has(id)) return { wrong: `The object "${id}" is both changed and removed.` };
  return { set, remove: [...new Set(patch.remove)] };
}

/* ---- the steps of each participant, and Undo of one's own --------------------------------------------------- */

/* how many steps of a participant are kept to be taken back, as the program keeps fifty commands */
export const KEPT_STEPS = 50;

interface Step {
  label: string;
  /* each object the step touched, as it was before and after; absent where it was not there */
  before: Map<string, ScribblesObject | undefined>;
  after: Map<string, ScribblesObject | undefined>;
  undone: boolean;
}

/* what Undo or Redo comes to: a change to carry out with its label, or why nothing changes */
export type Taken = { change: Change; label: string } | { refused: string };

const same = (a: unknown, b: unknown): boolean => JSON.stringify(a) === JSON.stringify(b);

/* The object with each property that is still as `from` left it put back to what `to` has; a property that another
   changed since stays as it is. The id and the type are never touched. */
function restored(now: ScribblesObject, from: ScribblesObject, to: ScribblesObject): ScribblesObject {
  const next: Record<string, unknown> = { ...now };
  const keys = new Set([...Object.keys(from), ...Object.keys(to)]);
  for (const key of keys) {
    if (key === 'id' || key === 'type') continue;
    const [was, will] = [
      (from as unknown as Record<string, unknown>)[key],
      (to as unknown as Record<string, unknown>)[key],
    ];
    if (!same(next[key], was)) continue;
    if (will === undefined) delete next[key];
    else next[key] = will;
  }
  return next as unknown as ScribblesObject;
}

/* The change that takes a drawing from what a step left (from) to what was before it (to), object by object; or, where
   an object the step changed or added is gone and the step did not remove it, why it cannot. who names whoever removed
   it, where it is known. */
function reversal(
  document: ScribblesDocument,
  from: Map<string, ScribblesObject | undefined>,
  to: Map<string, ScribblesObject | undefined>,
  gone: (id: string) => string,
): Change | { refused: string } {
  const now = byId(document);
  const change: Change = { set: [], remove: [] };
  for (const [id, left] of from) {
    const wanted = to.get(id);
    const current = now.get(id);
    if (left === undefined) {
      /* the step removed it: it comes back, unless something of that id is there again */
      if (wanted && !current) change.set.push(wanted);
      continue;
    }
    if (!current) return { refused: gone(id) };
    if (wanted === undefined) change.remove.push(id);
    else {
      const next = restored(current, left, wanted);
      if (lineOfObject(next) !== lineOfObject(current)) change.set.push(next);
    }
  }
  return change;
}

/* The steps of the participants of one collaboration, each its own. */
export class Steps {
  private readonly of = new Map<string, Step[]>();
  /* who removed an object last, so that an Undo that cannot be done says who */
  private readonly removedBy = new Map<string, string>();

  constructor(private readonly nameOf: (participant: string) => string) {}

  private list(participant: string): Step[] {
    let steps = this.of.get(participant);
    if (!steps) this.of.set(participant, (steps = []));
    return steps;
  }

  /* A participant carried out a change on a drawing: it is that participant's next step, and the steps that
     participant took back can no longer be done again. */
  did(participant: string, label: string, document: ScribblesDocument, change: Change): void {
    if (isEmpty(change)) return;
    const was = byId(document);
    const step: Step = { label, before: new Map(), after: new Map(), undone: false };
    for (const object of change.set) {
      step.before.set(object.id, was.get(object.id));
      step.after.set(object.id, object);
    }
    for (const id of change.remove) {
      if (!was.has(id)) continue;
      step.before.set(id, was.get(id));
      step.after.set(id, undefined);
      this.removedBy.set(id, participant);
    }
    const steps = this.list(participant);
    while (steps.at(-1)?.undone) steps.pop();
    steps.push(step);
    while (steps.length > KEPT_STEPS) steps.shift();
  }

  /* A change another made that is no step of anyone, as one from outside the IDE: who removed what is still known. */
  removedOutside(ids: readonly string[]): void {
    for (const id of ids) this.removedBy.delete(id);
  }

  private gone = (id: string): string => {
    const who = this.removedBy.get(id);
    return who ? `The object was deleted by ${this.nameOf(who)}.` : 'The object is no longer in the drawing.';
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
  undo(participant: string, document: ScribblesDocument): Taken {
    const steps = this.list(participant);
    let at = steps.length - 1;
    while (at >= 0 && steps[at].undone) at--;
    if (at < 0) return { refused: 'There is nothing to undo.' };
    const step = steps[at];
    const change = reversal(document, step.after, step.before, this.gone);
    if ('refused' in change) {
      steps.splice(at, 1);
      return change;
    }
    step.undone = true;
    for (const id of change.remove) this.removedBy.set(id, participant);
    return { change, label: step.label };
  }

  /* Does again a participant's own step that was taken back last. */
  redo(participant: string, document: ScribblesDocument): Taken {
    const steps = this.list(participant);
    const at = steps.findIndex(step => step.undone);
    if (at < 0) return { refused: 'There is nothing to redo.' };
    const step = steps[at];
    const change = reversal(document, step.before, step.after, this.gone);
    if ('refused' in change) {
      steps.splice(at);
      return change;
    }
    step.undone = false;
    for (const id of change.remove) this.removedBy.set(id, participant);
    return { change, label: step.label };
  }

  /* forgets a participant's steps, as when it leaves */
  forget(participant: string): void {
    this.of.delete(participant);
  }
}
