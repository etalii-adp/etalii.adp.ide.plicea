/* How a workflow is shared by a collaboration (spec 102): its text, in blocks, as every text document is shared
   (src/tools/base/collaborate/0.0.1/service/text.ts). Two people who change two steps at once change two stretches of the file, and
   the host keeps both. Nothing here reads a disk, draws, or knows a network. */
import type { Sharing } from '../../../../../../ide/ide-collaboration/0.0.1/public';

export const form: Sharing = kit =>
  kit.textForm('github-actions', 'adp/github-actions@0.0.1', 'GitHub Actions workflow');
