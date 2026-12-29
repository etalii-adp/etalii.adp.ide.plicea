/* How a Claude project item is shared by a collaboration (spec 102): the text of its .claude-project.yaml, in blocks, as
   every text document is shared (src/tools/base/collaborate/0.0.1/service/text.ts), so that a project one participant chooses is
   chosen for all. Nothing here reads a disk, draws, or knows a network. */
import type { Sharing } from '../../../../../ide/ide-collaboration/0.0.1/public';

export const form: Sharing = kit =>
  kit.textForm('ai-anthropic-project', 'adp/ai-anthropic-project@0.0.1', 'Claude project viewer');
