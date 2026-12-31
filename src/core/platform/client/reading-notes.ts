/* What keeps a tool from reading the notes of a document (src/core/platform/notes/notes.ts), for the client/reads.ts of
   every tool whose documents keep them. */
import { type Fault, first, list, maybe, needed, number, object, text } from './reading';

const note = object((members, at) =>
  first(
    needed(members.id, `${at}.id`, text),
    needed(members.text, `${at}.text`, text),
    needed(members.colour, `${at}.colour`, text),
    needed(members.x, `${at}.x`, number),
    needed(members.y, `${at}.y`, number),
    needed(members.width, `${at}.width`, number),
    needed(members.height, `${at}.height`, number),
    maybe(members.author, `${at}.author`, text),
    maybe(members.addedAt, `${at}.addedAt`, text),
  ),
);

/** The first fault of the notes of a document, which may have none. */
export const notesOf = (doc: Record<string, unknown>): Fault | undefined => maybe(doc.notes, 'notes', list(note));
