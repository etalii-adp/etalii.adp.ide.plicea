/* Where the cells of a notebook are once somebody else changed its text: a cell is named by its id, or by its place where
   it has none, when it is known again by what it says. Its commands work on the cells by their places, so the cells are
   where they were only while each still has its place. */
import { type Followed, followWords } from '../../../../../core/client/common/tool/kit';
import type { NotebookBox } from '../document';
import { readNotebook } from '../format/model';
import { cellKey } from './shared';

const keysOf = (text: string): Array<readonly [key: string, says: string]> =>
  readNotebook(text).cells.map(cell => [cellKey(cell), cell.id ? cellKey(cell) : cell.source] as const);
const followKeys = followWords<NotebookBox>(box => keysOf(box.text));

export const followElements: Followed<NotebookBox> = (from, to) => {
  const now = keysOf(to.text);
  const moves = followKeys(from, to);
  return { still: moves.still && keysOf(from.text).every(([key], at) => now[at]?.[0] === key), at: moves.at };
};
