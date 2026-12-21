/* What the Properties of a score say of it when nothing in it is selected (Peter's ask, 2026-12-16): the words of its
   header, its title among them, which the pages no longer show in a row of their own above them. */
import type { Item, PropGroup, PropRow } from '../../../../../core/client/common/tool/kit';
import { lastScore } from './shared';
import { present } from '../../../../../core/platform/present';

/* the fields of a header, as LilyPond and the Mutopia Project name them, and what they are called here */
const FIELDS: ReadonlyArray<readonly [string, string]> = [
  ['title', 'Title'],
  ['subtitle', 'Subtitle'],
  ['composer', 'Composer'],
  ['opus', 'Opus'],
  ['arranger', 'Arranger'],
  ['poet', 'Poet'],
  ['mutopiatitle', 'Mutopia title'],
  ['source', 'Source'],
  ['license', 'Licence'],
];

export const properties = (item: Item): PropGroup | false => {
  const score = lastScore(item);
  if (!score) {
    return false;
  }
  const headers = { ...score.books[0]?.headers, ...score.headers };
  const rows: PropRow[] = FIELDS.filter(([field]) => headers[field]).map(([field, label]) => [
    label,
    present(headers[field], 'headers[field]'),
  ]);
  rows.push(['Books', String(score.books.length)]);
  if (score.version) {
    rows.push(['LilyPond', score.version]);
  }
  return ['Score', rows];
};
