/* What an editor remembers of its document while others change it (spec 102): what is marked, and what is being named,
   by the places the tool calls them by, and the document those are places of. */
import { movedMark } from '../../../tool/shared/places';
import type { Followed } from '../../../../contract/contract';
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
