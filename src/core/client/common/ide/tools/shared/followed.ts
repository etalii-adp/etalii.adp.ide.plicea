/* What an editor remembers of its document while others change it (spec 102): what is marked, and what is being named,
   by the places the tool calls them by, and the document those are places of. */
import { movedMark } from '../../../tool/shared/places';
import type { Followed, Moves, Named } from '../../../../contract/contract';
import type { DeepReadonly } from '../../types';

export interface Marks {
  /* the element that was clicked, or several separated by a space */
  picked: string;
  /* what was picked when the Properties were given their sheet: while it stays picked, they keep showing the same one */
  shownOf: string;
  /* the element whose name is typed in place */
  renaming: string;
  /* the document they are elements of */
  of: unknown;
}

/* the same elements in the document as it is now, where a tool says how they are followed; one that is gone is marked,
   and named, no more */
export function followMarks<T>(
  marks: Marks,
  now: DeepReadonly<T> | null | undefined,
  follow: Followed<T> | undefined,
): void {
  if (!now || marks.of === now) {
    return;
  }
  if (follow && marks.of) {
    const moves = follow(marks.of as DeepReadonly<T>, now);
    marks.picked = movedMark(marks.picked, moves);
    marks.shownOf = movedMark(marks.shownOf, moves);
    marks.renaming = movedMark(marks.renaming, moves);
  }
  marks.of = now;
}

/* elements of the document a tool was drawn with, or just made, in the document as it is now */
export const placed = <T>(
  marked: string,
  from: DeepReadonly<T> | null | undefined,
  now: DeepReadonly<T> | null | undefined,
  follow: Followed<T> | undefined,
): string => (marked && follow && from && now && from !== now ? movedMark(marked, follow(from, now)) : marked);

/* The document a change is made of, of the one the tool was drawn with and the one there is by now: the one it was
   drawn with where the elements went elsewhere since, as their places are that one's, and none, so the newest, where
   each is still where it was, so that two quick changes of one value add up. */
export const meantFor =
  <T>(drawn: DeepReadonly<T> | null | undefined, follow: Followed<T> | undefined) =>
  (now: DeepReadonly<T>): DeepReadonly<T> | undefined =>
    follow && drawn && drawn !== now && !follow(drawn, now).still ? drawn : undefined;

/* ---- a document that is followed step by step ---- */

/* the most changes that are followed one after the other */
const MOST_STEPS = 200;
/* A tool's follow over all that changed since: each document that was shown leads to the one after it, so that an
   element whose colour one change sets and whose place another moves, while a person drags it, is still known. */
export function followSteps<T>(follow: Followed<T> | undefined): {
  /* the document of an item as it is now */
  saw: (item: string, doc: DeepReadonly<T> | null | undefined) => void;
  follow: Followed<T> | undefined;
} {
  type Doc = DeepReadonly<T> & object;
  const isDoc = (doc: unknown): doc is Doc => typeof doc === 'object' && doc !== null;
  const latest = new Map<string, Doc>();
  const after = new WeakMap<object, Doc>();
  /* the documents from one to another, the first left out; the last alone where they are not known to follow */
  const steps = (from: DeepReadonly<T>, to: DeepReadonly<T>): Array<DeepReadonly<T>> => {
    const found: Array<DeepReadonly<T>> = [];
    let at: unknown = from;
    while (isDoc(at) && found.length < MOST_STEPS) {
      at = after.get(at);
      if (isDoc(at)) {
        found.push(at);
      }
      if (at === to) {
        return found;
      }
    }
    return [to];
  };
  return {
    saw: (item, doc) => {
      const last = latest.get(item);
      if (!follow || !isDoc(doc) || last === doc) {
        return;
      }
      if (last) {
        after.set(last, doc);
      }
      latest.set(item, doc);
    },
    follow:
      follow &&
      ((from, to): Moves => {
        if (from === to) {
          return { still: true, at: element => element };
        }
        let was = from;
        const moves = steps(from, to).map(doc => {
          const step = follow(was, doc);
          was = doc;
          return step;
        });
        return {
          still: moves.every(step => step.still),
          at: element =>
            moves.reduce<string | undefined>((at, step) => (at === undefined ? undefined : step.at(at)), element),
        };
      }),
  };
}

/* ---- the elements a change is about ---- */

/* why a change was not made: what it is about was taken away by somebody else in the meantime */
class Gone extends Error {}
/* The elements a change is about, by where they are in the document it is made of. */
export const namedBy = (at: Moves['at']): Named => ({
  one: element => {
    const now = at(element);
    if (now === undefined) {
      throw new Gone(`${element} is gone.`);
    }
    return now;
  },
  all: elements => {
    const now = elements.flatMap(element => at(element) ?? []);
    if (elements.length && !now.length) {
      throw new Gone(`${elements.join(' ')} are gone.`);
    }
    return now;
  },
  at,
});
/* a change whose elements are gone is not made, and nothing is wrong */
export function unlessGone(error: unknown): void {
  if (!(error instanceof Gone)) {
    throw error;
  }
}
