/* How a Markdown document is shared by a collaboration (spec 102, as etalii.adp spec 107 applies it): its blocks, each an object of
   its own, as every text document is shared (src/core/storage/collaborate/text.ts). Nothing here reads a disk, draws, or
   knows a network. */
import type { SharedForm } from '../../../../../core/storage/collaborate/forms';
import { textForm } from '../../../../../core/storage/collaborate/text';

export const form: SharedForm = textForm('doc', 'adp/document-markdown@0.0.1', 'Markdown document');
