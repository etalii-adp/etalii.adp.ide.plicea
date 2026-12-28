/* How an HTML document is shared by a collaboration (spec 102, as etalii.adp spec 107 applies it): its blocks, each an object of
   its own, as every text document is shared (src/core/storage/collaborate/text.ts). Nothing here reads a disk, draws, or
   knows a network. */
import type { Sharing } from '../../../../../ide/ide-collaboration/0.0.1/public';

export const form: Sharing = kit => kit.textForm('document-html', 'adp/document-html@0.0.1', 'HTML document');
