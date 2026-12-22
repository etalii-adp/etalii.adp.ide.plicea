/* What keeps the canvas of a project's structure from being read: its elements, each a C# type, a figure or a note with
   its place and size, and the arrows, each naming its two elements by their ids. */
import {
  document,
  first,
  list,
  maybe,
  needed,
  number,
  object,
  oneOf,
  text,
} from '../../../../../core/platform/client/reading';
import { TYPE_FORMS } from '../../../../libraries/library-dotnet/0.0.1/public';

const element = object((members, at) =>
  first(
    needed(members.id, `${at}.id`, text),
    needed(members.is, `${at}.is`, oneOf('type', 'figure', 'note')),
    needed(members.x, `${at}.x`, number),
    needed(members.y, `${at}.y`, number),
    needed(members.width, `${at}.width`, number),
    needed(members.height, `${at}.height`, number),
    ...(members.is === 'type'
      ? [
          needed(members.type, `${at}.type`, text),
          needed(members.form, `${at}.form`, oneOf(...TYPE_FORMS)),
          needed(members.file, `${at}.file`, text),
          maybe(members.figure, `${at}.figure`, text),
        ]
      : members.is === 'figure'
        ? [needed(members.figure, `${at}.figure`, text), needed(members.label, `${at}.label`, text)]
        : [
            needed(members.text, `${at}.text`, text),
            maybe(members.of, `${at}.of`, text),
            needed(members.colour, `${at}.colour`, text),
            maybe(members.author, `${at}.author`, text),
            maybe(members.addedAt, `${at}.addedAt`, text),
          ]),
  ),
);
const relation = object((members, at) =>
  first(
    needed(members.id, `${at}.id`, text),
    needed(members.from, `${at}.from`, text),
    needed(members.to, `${at}.to`, text),
    maybe(members.fromAnchor, `${at}.fromAnchor`, text),
    maybe(members.toAnchor, `${at}.toAnchor`, text),
    maybe(members.label, `${at}.label`, text),
  ),
);

export const reads = document(doc =>
  first(needed(doc.elements, 'elements', list(element)), needed(doc.relations, 'relations', list(relation))),
);
