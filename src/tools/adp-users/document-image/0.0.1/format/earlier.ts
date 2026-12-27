/* The images of the first version of the tool: a JSON file beside a picture file, which named it and kept what was done to
   it. They are read here, so that a picture file can be made of one (client/opened.ts) and the checks can say what it
   is. */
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
import { EFFECTS, MARK_KINDS, TURNS, type ImageDocument } from '../document';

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
const turn = (value: unknown, at: string): Fault | undefined =>
  (TURNS as readonly unknown[]).includes(value) ? undefined : `${at} is not 0, 90, 180 or 270`;

const read = document(doc =>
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

/** An image as it was kept beside its picture file: which that is, by its path from the folder the image is in. */
export interface EarlierImage extends ImageDocument {
  image: string;
}
/** The image of the first version a file holds, where it holds one. */
export function earlierImage(bytes: Uint8Array): EarlierImage | undefined {
  if (bytes[0] !== 0x7b) {
    return undefined;
  }
  try {
    const value: unknown = JSON.parse(new TextDecoder().decode(bytes));
    return read(value) === undefined ? (value as EarlierImage) : undefined;
  } catch {
    return undefined;
  }
}
