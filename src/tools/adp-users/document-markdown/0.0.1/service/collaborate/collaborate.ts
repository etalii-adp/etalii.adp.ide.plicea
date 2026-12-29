/* How a Markdown document is shared by a collaboration (spec 102, as etalii.adp spec 107 applies it): its blocks, each an object of
   its own, as every text document is shared (src/tools/base/collaborate/0.0.1/service/text.ts). Nothing here reads a disk, draws, or
   knows a network. */
import type { Sharing } from '../../../../../ide/ide-collaboration/0.0.1/public';

export const form: Sharing = kit =>
  kit.textForm('document-markdown', 'adp/document-markdown@0.0.1', 'Markdown document');
