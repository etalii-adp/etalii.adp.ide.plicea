/* What the console adds to the page (etalii.adp spec 113, contracts/page-part.md): the Console tool window. The page
   starts it with what it reaches of the page (reach.ts); what is written comes from the tools (public.ts). */
import type { PagePart } from '../../../../../core/client/common/tool/kit';
import { hearAll } from './hearing';
import { reachOf } from './reach';
import { renderConsole } from './window';

export const part: PagePart = {
  /* without a tool that builds, tests or runs something there is nothing to show, and the page has no console */
  forKinds: kind => !!kind.outputs,
  start: reach => {
    reachOf(reach);
    hearAll();
  },
  drawn: [{ window: 'console', stores: ['Solution'], draw: renderConsole }],
};
