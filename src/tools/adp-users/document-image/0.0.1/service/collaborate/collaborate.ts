/* How an image is shared by a collaboration (spec 102): the picture is one object, whole, so that of two participants who
   change it at once the last one is kept. A message of a collaboration holds so much, and a photo is often larger: such a
   picture is sent as a smaller copy, which a guest looks at, and stays whole at the host, who alone changes it. Nothing
   here reads a disk, draws, or knows a network. */
import { base64Of, bytesOf, isBase64 } from '../../../../../../core/platform/texts/base64';
import type { Lines, Shared, SharedForm, Welcomed } from '../../../../../ide/ide-collaboration/0.0.1/public';
import {
  decoded,
  imageInfo,
  jpegOf,
  onWhite,
  smallerPixels,
  type Pixels,
} from '../../../../../libraries/library-image/0.0.1/public';
import { MOST_SHARED, REDUCED } from '../../document';
import { ignored } from '../../../../../../core/log';

interface PictureObject {
  readonly id: 'p';
  /* the picture file in base64 */
  readonly picture: string;
}
const ID = 'p';
const sharedAs = (picture: string): Shared<PictureObject> => ({ objects: [{ id: ID, picture }] });
const pictureIn = (shared: Shared): string =>
  (shared.objects.find(object => object.id === ID) as PictureObject | undefined)?.picture ?? '';

const LINES: Lines = {
  lineOf: object => JSON.stringify({ id: ID, picture: (object as PictureObject).picture }),
  objectOf: line => {
    try {
      const { id, picture, ...more } = JSON.parse(line) as Partial<PictureObject>;
      return id === ID && typeof picture === 'string' && !Object.keys(more).length && isPicture(picture)
        ? { id, picture }
        : undefined;
    } catch {
      return undefined;
    }
  },
};
/* what a participant may put in the place of the picture: a picture, or nothing yet */
const isPicture = (text: string): boolean =>
  text === '' || (text.length <= MOST_SHARED && isBase64(text) && !!imageInfo(bytesOf(text)));

/* ---- the smaller copy of a large picture ---- */

/* how wide or high a smaller copy is at most, and how well it is kept, each tried until it is small enough */
const TRIED = [
  [1920, 0.8],
  [1600, 0.7],
  [1200, 0.6],
  [800, 0.5],
] as const;
/* a picture of so many pixels takes too long to be made smaller while the page waits */
const MOST_PIXELS = 40_000_000;
/* what is sent of a picture nothing smaller can be made of: a grey sheet */
const NOTHING: Pixels = { width: 4, height: 3, data: new Uint8ClampedArray(48).fill(200) };

function reducedOf(text: string): string {
  try {
    const bytes = bytesOf(text);
    const info = imageInfo(bytes);
    if (info && info.width * info.height <= MOST_PIXELS) {
      const picture = onWhite(decoded(bytes));
      const longest = Math.max(picture.width, picture.height);
      for (const [most, quality] of TRIED) {
        const by = Math.min(1, most / longest);
        const smaller =
          by < 1
            ? smallerPixels(
                picture,
                Math.max(1, Math.round(picture.width * by)),
                Math.max(1, Math.round(picture.height * by)),
              )
            : picture;
        const made = base64Of(jpegOf(smaller, quality, [REDUCED]));
        if (made.length <= MOST_SHARED) {
          return made;
        }
      }
    }
  } catch (error) {
    /* a file that is no picture, or a damaged one, is not shown to a guest either */ ignored(
      'document-image/collaborate',
    )(error);
  }
  return base64Of(jpegOf(NOTHING, 0.8, [REDUCED]));
}

/* The smaller copies this page made, and the picture each was made of: what is written at the host is always the whole
   picture. They are kept while the page is open, since Undo may lead back to any of them. */
const copies = new Map<string, string>();
const wholes = new Map<string, string>();
function sent(text: string): string {
  if (text.length <= MOST_SHARED) {
    return text;
  }
  let copy = copies.get(text);
  if (copy === undefined) {
    copy = reducedOf(text);
    /* two pictures may look the same once they are smaller: a copy stands for one picture alone */
    for (let n = 2; wholes.has(copy) && wholes.get(copy) !== text; n++) {
      copy = base64Of(jpegOf(decoded(bytesOf(copy)), 0.8, [REDUCED, String(n)]));
    }
    copies.set(text, copy);
    wholes.set(copy, text);
  }
  return copy;
}

/* ---- the form ---- */

/* what identifies a document */
type Identity = Extract<Welcomed, { identity: unknown }>['identity'];
const UNREAD = 'The image cannot be read.';
export const form: SharedForm = {
  kind: 'document-image',
  fileKind: 'adp/document-image@0.0.1',
  called: 'image',
  lines: LINES,
  sharedOf: doc => sharedAs(sent(typeof doc === 'string' ? doc : '')),
  docOf: shared => {
    const picture = pictureIn(shared);
    return wholes.get(picture) ?? picture;
  },
  welcomeText: (identity, shared) =>
    JSON.stringify({
      identity: { id: identity.id, name: identity.name, kind: identity.kind },
      picture: pictureIn(shared),
    }),
  welcomed: text => {
    try {
      const read = JSON.parse(text) as { identity?: Partial<Identity>; picture?: unknown };
      const { id, name, kind } = read.identity ?? {};
      if (
        typeof id !== 'string' ||
        typeof name !== 'string' ||
        typeof kind !== 'string' ||
        typeof read.picture !== 'string' ||
        !isPicture(read.picture)
      ) {
        return { error: UNREAD };
      }
      return { identity: { header: [], id, name, kind }, shared: sharedAs(read.picture) };
    } catch {
      return { error: UNREAD };
    }
  },
  pageText: (_identity, shared) => pictureIn(shared),
  pageDoc: text => (isPicture(text) ? { doc: text } : { error: UNREAD }),
};
