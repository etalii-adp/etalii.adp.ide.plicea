/* What keeps the Wardley map's tool from reading a document: its components, each with a name, how visible and how
   evolved it is, and its needs, each two components by their places. A component that stands outside the plane, or a need
   of a component that is not there, is no fault here: it is listed in the Problems (service/checks). */
import {
  document,
  first,
  flag,
  list,
  maybe,
  needed,
  number,
  object,
  text,
} from '../../../../../core/platform/client/reading';
import { notesOf } from '../../../../../core/platform/client/reading-notes';

const component = object((members, at) =>
  first(
    maybe(members.id, `${at}.id`, text),
    needed(members.name, `${at}.name`, text),
    needed(members.visibility, `${at}.visibility`, number),
    needed(members.evolution, `${at}.evolution`, number),
    maybe(members.user, `${at}.user`, flag),
    maybe(members.evolving, `${at}.evolving`, number),
    maybe(members.link, `${at}.link`, text),
  ),
);

export const reads = document(doc =>
  first(
    needed(doc.components, 'components', list(component)),
    needed(doc.needs, 'needs', list(list(number))),
    notesOf(doc),
  ),
);
