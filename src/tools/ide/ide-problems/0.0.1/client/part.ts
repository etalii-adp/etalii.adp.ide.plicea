/* What the Problems add to the page (etalii.adp spec 113, contracts/page-part.md): the Problems tool window, and the one
   way the tools say what they found wrong with the documents they show, which the page lists everywhere it lists
   problems (PageProblems). The page starts it with what it reaches of the page (reach.ts). */
import type { PagePart } from '../../../../../core/client/common/tool/kit';
import { reachOf } from './reach';
import { failed, problemsNow, report } from './reported';
import { renderProblems } from './window';

export const part: PagePart = {
  start: reachOf,
  /* the Problems name what is wrong in the hierarchy and its documents */
  drawn: [{ window: 'problems', stores: ['Solution', 'Content', 'Git'], draw: renderProblems }],
  problems: { report, now: problemsNow, failed },
};
