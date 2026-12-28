/* What keeps the graph query's tool from reading a document: the text of its query, and how it shows what it finds. A
   query that is none is no fault here: the editor says what is wrong with it, and so do the Problems (service/checks). */
import { document, first, maybe, needed, text } from '../../../../../core/platform/client/reading';

export const reads = document(doc => first(needed(doc.text, 'text', text), maybe(doc.shows, 'shows', text)));
