/* How an OWL ontology is shared by a collaboration (spec 102): the text of its .ttl file, in blocks, as every text
   document is shared (src/core/storage/collaborate/text.ts), so that a class one participant adds is added for all,
   and two who change two entities at once change two statements of the text. Nothing here reads a disk, draws, or
   knows a network. */
import type { Sharing } from '../../../../../ide/ide-collaboration/0.0.1/public';

export const form: Sharing = kit => kit.textForm('data-ontology-owl', 'adp/data-ontology-owl@0.0.1', 'OWL ontology');
