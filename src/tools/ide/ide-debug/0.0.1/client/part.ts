/* What debugging adds to the page (etalii.adp spec 113, contracts/page-part.md): the Debug tool window, the breakpoints
   the code editor shows beside the lines of a file a tool debugs (PageDebug), and what the tools ask to debug a
   program through their debugger (HostDebug). The page starts it with what it reaches of the page (reach.ts). */
import type { PagePart } from '../../../../../core/client/common/tool/kit';
import { reachOf } from './reach';
import { debugging, marks } from './session';
import { renderDebug } from './window';

export const part: PagePart = {
  /* without a tool that debugs a program there is nothing to debug, and the page shows none of it */
  forKinds: kind => !!kind.debugs?.length,
  start: reachOf,
  /* the window reads only what debugging keeps (reach.ts); the Solution, so that a project opened anew shows its own
     breakpoints */
  drawn: [{ window: 'debug', stores: ['Solution'], draw: renderDebug }],
  debug: { ...marks, host: debugging },
};
