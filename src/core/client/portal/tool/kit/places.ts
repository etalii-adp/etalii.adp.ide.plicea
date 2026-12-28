/* Where the elements of a document went when it changed (spec 102). A tool names an element by its place in the
   document, as the second branch or the third variable, and a place is another element's once somebody else, or the
   agent, added one before it or took one away. The document area follows what is marked and what is being named from
   the document they were read in to the document as it is, so that a name lands on the element it was typed for, and a
   tool says how its elements are known again: by their ids, or by what they hold where its document has none. */
import type { DeepReadonly } from '../../../contract/types';
import type { Followed, Moves } from '../../../contract/contract';
import { idsOf, pickedOf } from './controls/select/held-select';

export type { Followed };

/* the elements of a document by what the tool calls them, each with the id it is known by, if it has one */
export type Places = Iterable<readonly [element: string, id: string | undefined]>;

/* the elements with an id each has alone: the second of two with one id is told from the first */
function told(places: Places): Map<string, string | undefined> {
  const seen = new Map<string, number>();
  const known = new Map<string, string | undefined>();
  for (const [element, id] of places) {
    const times = id ? (seen.get(id) ?? 0) : 0;
    if (id) {
      seen.set(id, times + 1);
    }
    known.set(element, id ? `${id} ${times}` : undefined);
  }
  return known;
}

/* How a tool whose elements have ids follows them. An element without one is taken to be where it was, as one whose
   document got its ids a moment ago, and what is no element of the document (the document itself) is left as it is. */
export const followIds =
  <T>(placesOf: (doc: DeepReadonly<T>) => Places): Followed<T> =>
  (from, to): Moves => {
    const [was, now] = [told(placesOf(from)), told(placesOf(to))];
    const stays = (element: string, id: string | undefined): boolean =>
      now.has(element) && (!id || !now.get(element) || now.get(element) === id);
    const elementOf = new Map([...now].flatMap(([element, id]) => (id ? [[id, element] as const] : [])));
    return {
      still: [...was].every(([element, id]) => stays(element, id)),
      at: element => {
        if (!was.has(element)) {
          return element;
        }
        const id = was.get(element);
        return stays(element, id) ? element : id ? elementOf.get(id) : undefined;
      },
    };
  };

/* what is marked, one element or several, where it is after the moves; what is gone is marked no more */
export const movedMark = (marked: string, moves: Moves): string =>
  pickedOf(idsOf(marked).flatMap(element => moves.at(element) ?? []));

/* How a tool whose elements have no ids follows them, as those of a text: by what each says. An element is the one at
   its place where that says the same, then the first from elsewhere that does, then the one at its place that says
   something else, as one that was renamed, and otherwise it is gone. What an element says can be its id, where only
   some have one: it is sure then, and one that is sure is never taken for another that says something else. */
export const followWords =
  <T>(
    placesOf: (doc: DeepReadonly<T>) => Iterable<readonly [element: string, says: string, sure?: boolean]>,
  ): Followed<T> =>
  (from, to): Moves => {
    const [before, after] = [[...placesOf(from)], [...placesOf(to)]];
    const was = new Map(before.map(([element, says]) => [element, says]));
    const now = new Map(after.map(([element, says]) => [element, says]));
    const sure = new Set(before.flatMap(([element, , known]) => (known ? [element] : [])));
    const went = new Map<string, string>();
    const taken = new Set<string>();
    const take = (element: string, at: string): void => {
      went.set(element, at);
      taken.add(at);
    };
    for (const [element, says] of was) {
      if (now.get(element) === says) {
        take(element, element);
      }
    }
    const elsewhere = new Map<string, string[]>();
    for (const [element, says] of now) {
      if (!taken.has(element)) {
        elsewhere.set(says, [...(elsewhere.get(says) ?? []), element]);
      }
    }
    for (const [element, says] of was) {
      const at = went.has(element) ? undefined : elsewhere.get(says)?.shift();
      if (at !== undefined) {
        take(element, at);
      }
    }
    for (const element of was.keys()) {
      if (!went.has(element) && !sure.has(element) && now.has(element) && !taken.has(element)) {
        take(element, element);
      }
    }
    return {
      still: [...was.keys()].every(element => went.get(element) === element),
      at: element => (was.has(element) ? went.get(element) : element),
    };
  };

/* The number of an element ("e.3") in the document as it is drawn now, of the one it was pressed in, for a gesture that
   goes on while somebody else changes the document; below 0 where it is gone. */
export const placeNow = <T>(follow: Followed<T>, from: DeepReadonly<T>, to: DeepReadonly<T>, element: string): number =>
  Number(follow(from, to).at(element)?.split('.')[1] ?? -1);
