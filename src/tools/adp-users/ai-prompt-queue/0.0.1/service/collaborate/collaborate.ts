/* How a prompt queue is shared by a collaboration (spec 102, as etalii.adp spec 111's queue is a Markdown file): its
   text, in blocks, as every text document is shared (src/core/storage/collaborate/text.ts). Two people who change two
   entries at once change two stretches of the text, and the host keeps both. Nothing here reads a disk, draws, or
   knows a network. */
import type { Sharing } from '../../../../../ide/ide-collaboration/0.0.1/public';

export const form: Sharing = kit => kit.textForm('ai-prompt-queue', 'adp/ai-prompt-queue@0.0.1', 'Prompt queue');
