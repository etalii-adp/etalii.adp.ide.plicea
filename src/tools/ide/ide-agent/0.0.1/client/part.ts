/* What the Agent adds to the page (etalii.adp spec 113, contracts/page-part.md): the Agent tool window, a conversation
   with the agent about the project, which asks of what is selected. A page without the Agent tool window mounts and
   draws nothing of it. The page starts it with what it reaches of the page (reach.ts). */
import type { PagePart, PageReach } from '../../../../../core/client/common/tool/kit';
import { reachOf } from './reach';
import { agentAsDocument, agentFollowsSelection, mountAgent, renderAgent } from './window';

export const part: PagePart = {
  start: (reach: PageReach) => {
    reachOf(reach);
    if (reach.windows.offered('agent')) {
      mountAgent();
    }
  },
  /* the conversations are the agent's store, and what they are about is in the hierarchy; it can show as a document of
     the document area too, with its buttons where a document has its ways */
  drawn: [{ window: 'agent', stores: ['Agent', 'Solution'], draw: renderAgent, document: agentAsDocument }],
  follows: agentFollowsSelection,
};
