/* What the Properties add to the page (etalii.adp spec 113, contracts/page-part.md): the Properties tool window, which
   shows the sheet of what is selected, or of the part of a tool that was picked. The page says what the sheet of an
   item holds (PageProperties); the part draws it. The page starts it with what it reaches of the page (reach.ts). */
import type { PagePart } from '../../../../../core/client/common/tool/kit';
import { reachOf } from './reach';
import { renderProps } from './window';

export const part: PagePart = {
  start: reachOf,
  /* a sheet says what the hierarchy, git, the files and the levels hold of an item, and the administration's own */
  drawn: [{ window: 'properties', stores: ['Solution', 'Git', 'Content', 'Levels', 'Admin'], draw: renderProps }],
};
