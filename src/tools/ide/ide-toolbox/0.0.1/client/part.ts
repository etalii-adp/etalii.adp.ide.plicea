/* What the Toolbox adds to the page (etalii.adp spec 113, contracts/page-part.md): the Toolbox tool window, which shows
   what the document area offers (PageToolbox), and what a tool offers there through the host (the host's toolbox
   face). The page starts it with what it reaches of the page. */
import type { PagePart } from '../../../../../core/client/common/tool/kit';
import { kindEntries, kindOf, lockedBy, offerFor, offers, reachOf, renderToolbox, toolOffers } from './window';

export const part: PagePart = {
  start: reachOf,
  toolbox: { show: offers, offerFor, offers: toolOffers, kindEntries, kindOf, lockedBy, render: renderToolbox },
};
