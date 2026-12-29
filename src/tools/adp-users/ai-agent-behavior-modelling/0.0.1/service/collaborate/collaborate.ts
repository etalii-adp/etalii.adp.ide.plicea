/* How a behavior model is shared by a collaboration (spec 102): its text, in blocks, as every text document is shared
   (src/tools/base/collaborate/0.0.1/service/text.ts). Two people who change two nodes at once change two stretches of the Markdown
   file, and the host keeps both. The registration beside the file, which holds where nodes were dragged to, is the
   host's own and is not shared. Nothing here reads a disk, draws, or knows a network. */
import type { Sharing } from '../../../../../ide/ide-collaboration/0.0.1/public';

export const form: Sharing = kit =>
  kit.textForm('ai-agent-behavior-modelling', 'adp/ai-agent-behavior-modelling@0.0.1', 'Agent behavior model');
