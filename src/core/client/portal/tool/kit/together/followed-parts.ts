/* Where the parts of a file went when somebody else changed it (spec 102), for a tool that shows a file as another
   program wrote it: a drawing, a report, a formula, a scene. Of such a file some parts have an id or a name and others
   have none, and are called by the place they lie at. A part is known again by its id, then among those of what holds it
   by what the file holds of it, then as the one between the same neighbours that is most like it, as one whose colour
   was changed, and then anywhere by what the file holds of it, as one that was put into a group. */
import type { DeepReadonly } from '../../../../contract/types';
import type { Followed } from '../../../../contract/contract';

export interface FilePart {
  /* what the tool calls it */
  readonly element: string;
  /* what holds it, by what the tool calls that; the file itself where nothing does */
  readonly within?: string | undefined;
  /* the id or the name it has itself */
  readonly id?: string | undefined;
  /* its id is never changed for another: once that is gone, so is the part */
  readonly fixed?: boolean;
  /* what the file holds of it */
  readonly says: string;
}

/* how much two parts say alike, from 0 to 1: what both start and end with, of the shorter one */
function likeness(one: string, other: string): number {
  const least = Math.min(one.length, other.length);
  if (!least) {
    return one === other ? 1 : 0;
  }
  let start = 0;
  while (start < least && one[start] === other[start]) {
    start++;
  }
  let end = 0;
  while (end < least - start && one[one.length - 1 - end] === other[other.length - 1 - end]) {
    end++;
  }
  return (start + end) / least;
}
/* the least two parts say alike to be taken for one that was changed */
const ALIKE = 0.4;
/* the most parts between two neighbours that are compared each with each */
const COMPARED = 60;

/* the parts of a file, and those each of them holds, in the order they are written in */
interface Parts {
  readonly all: ReadonlyMap<string, FilePart>;
  readonly held: ReadonlyMap<string | undefined, readonly FilePart[]>;
}
function partsOf(parts: Iterable<FilePart>): Parts {
  const all = new Map<string, FilePart>();
  const held = new Map<string | undefined, FilePart[]>();
  for (const part of parts) {
    if (all.has(part.element)) {
      continue;
    }
    all.set(part.element, part);
    const beside = held.get(part.within);
    if (beside) {
      beside.push(part);
    } else {
      held.set(part.within, [part]);
    }
  }
  return { all, held };
}

/* which part of the file as it is each part of it as it was is; one that is gone is not in it */
function wentTo(was: Parts, now: Parts): Map<string, string> {
  const went = new Map<string, string>();
  const taken = new Set<string>();
  const take = (part: FilePart, at: FilePart): void => {
    went.set(part.element, at.element);
    taken.add(at.element);
  };
  const open = (part: FilePart): boolean => !went.has(part.element) && !(part.fixed && part.id);
  const free = (part: FilePart): boolean => !taken.has(part.element);
  /* the parts that say the same, in the order both are written in */
  const alike = (parts: readonly FilePart[], among: readonly FilePart[]): void => {
    const saying = new Map<string, FilePart[]>();
    for (const one of among.filter(free)) {
      const same = saying.get(one.says);
      if (same) {
        same.push(one);
      } else {
        saying.set(one.says, [one]);
      }
    }
    for (const part of parts.filter(open)) {
      const at = saying.get(part.says)?.shift();
      if (at) {
        take(part, at);
      }
    }
  };
  /* the parts between two neighbours that say something else now: the ones most alike first */
  const changed = (parts: readonly FilePart[], among: readonly FilePart[]): void => {
    if (!parts.length || !among.length || parts.length * among.length > COMPARED * COMPARED) {
      return;
    }
    const pairs = parts
      .flatMap(part => among.map(at => ({ part, at, likeness: likeness(part.says, at.says) })))
      .filter(pair => pair.likeness >= ALIKE)
      .sort((one, other) => other.likeness - one.likeness);
    for (const { part, at } of pairs) {
      if (open(part) && free(at)) {
        take(part, at);
      }
    }
  };
  /* the parts that one part holds, in what it is now */
  const within = (holder: string | undefined, holds: string | undefined): void => {
    const [before, after] = [was.held.get(holder) ?? [], now.held.get(holds) ?? []];
    alike(before, after);
    const placeOf = new Map(after.map((part, at) => [part.element, at]));
    let from = 0;
    let between: FilePart[] = [];
    for (const part of [...before, undefined]) {
      const to = part ? placeOf.get(went.get(part.element) ?? '') : after.length;
      if (to !== undefined) {
        changed(between, after.slice(from, to).filter(free));
        [from, between] = [to + 1, []];
      } else if (part && open(part)) {
        between.push(part);
      }
    }
    for (const part of before) {
      const at = went.get(part.element);
      if (at !== undefined) {
        within(part.element, at);
      }
    }
  };
  const byId = new Map([...now.all.values()].flatMap(part => (part.id ? [[part.id, part] as const] : [])));
  for (const part of was.all.values()) {
    const at = part.id ? byId.get(part.id) : undefined;
    if (at && free(at)) {
      take(part, at);
    }
  }
  within(undefined, undefined);
  const left = [...now.all.values()].filter(free);
  for (const part of was.all.values()) {
    if (open(part)) {
      const at = left.find(one => free(one) && one.says === part.says);
      if (at) {
        take(part, at);
        within(part.element, at.element);
      }
    }
  }
  return went;
}

/* How a tool follows the parts of its file, each document read once. What is no part of the file, as the drawing
   itself, stays what it is called. */
export function followParts<T extends object>(read: (doc: DeepReadonly<T>) => Iterable<FilePart>): Followed<T> {
  const known = new WeakMap<object, Parts>();
  const of = (doc: DeepReadonly<T>): Parts => {
    const parts = known.get(doc) ?? partsOf(read(doc));
    known.set(doc, parts);
    return parts;
  };
  return (from, to) => {
    const was = of(from);
    const went = wentTo(was, of(to));
    return {
      still: [...was.all.keys()].every(element => went.get(element) === element),
      at: element => (was.all.has(element) ? went.get(element) : element),
    };
  };
}
