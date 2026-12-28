/* How a requirement document is shared by a collaboration (spec 102): its text, in blocks, as every text document is
   shared (src/tools/base/collaborate/0.0.1/service/text.ts). Two people who change two entries at once change two stretches of the
   Markdown file, and the host keeps both. The registration beside the file, which holds how the document is shown
   (colours, what is collapsed, stored filters, widths), is the host's own and is not shared. Nothing here reads a
   disk, draws, or knows a network. */
import type { Sharing } from '../../../../../ide/ide-collaboration/0.0.1/public';

export const form: Sharing = kit =>
  kit.textForm(
    'requirements-hierarchical-designer',
    'adp/requirements-hierarchical-designer@0.0.1',
    'Requirement document',
  );
