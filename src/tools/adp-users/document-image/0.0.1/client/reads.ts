/* What keeps the image's tool from reading a document: the picture file it names, how that is turned, cropped and
   adjusted, and what is drawn on it, each with an id, what it is, its place, its size and its colour. */
import {
  document,
  first,
  flag,
  list,
  maybe,
  needed,
  number,
  object,
  oneOf,
  text,
  type Fault,
} from '../../../../../core/platform/client/reading';
import { EFFECTS, MARK_KINDS, TURNS } from '../document';

const box = object((members, at) =>
  first(
    needed(members.x, `${at}.x`, number),
    needed(members.y, `${at}.y`, number),
    needed(members.width, `${at}.width`, number),
    needed(members.height, `${at}.height`, number),
  ),
);
const mark = object((members, at) =>
  first(
    needed(members.id, `${at}.id`, text),
    needed(members.kind, `${at}.kind`, oneOf(...MARK_KINDS)),
    box(members, at),
    maybe(members.angle, `${at}.angle`, number),
    needed(members.colour, `${at}.colour`, text),
    maybe(members.line, `${at}.line`, number),
    maybe(members.filled, `${at}.filled`, flag),
    maybe(members.text, `${at}.text`, text),
    maybe(members.size, `${at}.size`, number),
    maybe(members.points, `${at}.points`, list(number)),
  ),
);
const adjust = object((members, at) =>
  first(
    needed(members.brightness, `${at}.brightness`, number),
    needed(members.contrast, `${at}.contrast`, number),
    needed(members.saturation, `${at}.saturation`, number),
  ),
);
const turn = (value: unknown, at: string): Fault =>
  (TURNS as readonly unknown[]).includes(value) ? undefined : `${at} is not 0, 90, 180 or 270`;

export const reads = document(doc =>
  first(
    needed(doc.image, 'image', text),
    needed(doc.turn, 'turn', turn),
    needed(doc.mirrored, 'mirrored', flag),
    maybe(doc.crop, 'crop', box),
    needed(doc.adjust, 'adjust', adjust),
    needed(doc.effect, 'effect', oneOf(...EFFECTS)),
    needed(doc.marks, 'marks', list(mark)),
  ),
);
