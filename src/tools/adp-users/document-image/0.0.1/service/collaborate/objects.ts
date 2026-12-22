/* An image as a shared document (spec 102): the picture it shows with what is done to it is one object, and everything
   drawn on it another, known by its id, so that two participants who draw at once both keep what they drew. Each keeps
   its place from the back to the front by a number (collaborate's order). Nothing here draws. */
import { newShortGuid } from '../../../../../../core/platform/ids';
import type { Lines, Shared, SharingKit } from '../../../../../ide/ide-collaboration/0.0.1/public';
import { reads } from '../../client/reads';
import { untouched, type ImageDocument, type Mark } from '../../document';

/* the picture itself, and something drawn on it (`m.` and its id) with the number of its place */
export type ImageObject =
  ({ id: 'd'; t: 'd' } & Omit<ImageDocument, 'marks'>) | ({ id: string; t: 'm'; order: number } & Omit<Mark, 'id'>);
export type ImageShared = Shared<ImageObject>;
type MarkObject = Extract<ImageObject, { t: 'm' }>;

/* an id it may have, short enough that it is one of the protocol with what tells what it is */
const ID = /^\S{1,60}$/;
const MOST_TEXT = 100_000;
const KEYS = {
  d: ['id', 't', 'image', 'turn', 'mirrored', 'crop', 'adjust', 'effect'],
  m: [
    ...['id', 't', 'order', 'kind', 'x', 'y', 'width', 'height', 'angle', 'colour', 'line', 'filled', 'text', 'size'],
    'points',
  ],
} as const;

export const isImageDocument = (value: unknown): value is ImageDocument =>
  typeof value === 'object' && value !== null && reads(value) === undefined;

/* an object as one line: its members in one order, so that the same object is the same line */
function lineOf(object: ImageObject): string {
  const line: Record<string, unknown> = {};
  for (const key of KEYS[object.t]) {
    const value = (object as unknown as Record<string, unknown>)[key];
    if (value !== undefined) {
      line[key] = value;
    }
  }
  return JSON.stringify(line);
}
/* the object a line holds, where it is one an image can hold */
function objectOf(text: string): ImageObject | undefined {
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    return undefined;
  }
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return undefined;
  }
  const { id, t, order, ...members } = value as Record<string, unknown>;
  if ((t !== 'd' && t !== 'm') || typeof id !== 'string' || text.length > MOST_TEXT * 10) {
    return undefined;
  }
  if (Object.keys(value).some(key => !(KEYS[t] as readonly string[]).includes(key))) {
    return undefined;
  }
  const valid =
    t === 'd'
      ? id === 'd' && isImageDocument({ ...members, marks: [] })
      : id.startsWith('m.') &&
        ID.test(id.slice(2)) &&
        typeof order === 'number' &&
        Number.isFinite(order) &&
        isImageDocument({ ...untouched(), marks: [{ id: id.slice(2), ...members }] });
  return valid ? (value as ImageObject) : undefined;
}
export const IMAGE_LINES: Lines<ImageObject> = { lineOf, objectOf };

/* the document, made of its objects */
export function imageDocOf(shared: ImageShared): ImageDocument {
  const marks = shared.objects
    .filter((object): object is MarkObject => object.t === 'm')
    .sort((a, b) => a.order - b.order)
    .map(({ id, t: _t, order: _order, ...mark }): Mark => ({ id: id.slice(2), ...mark }));
  const whole = shared.objects.find(object => object.t === 'd');
  if (!whole) {
    return { ...untouched(), marks };
  }
  const { id: _id, t: _t, ...picture } = whole;
  return { ...picture, marks };
}

/* what is drawn with an id for each that has none it can be shared by, or one that something before it has */
function withIds(marks: readonly Mark[]): Mark[] {
  const taken = new Set<string>();
  return marks.map(mark => {
    const id = ID.test(mark.id) && !taken.has(mark.id) ? mark.id : newShortGuid();
    taken.add(id);
    return { ...mark, id };
  });
}

/* the objects of a document a person changed, keeping the numbers of what kept its place */
export function imageSharedOf(
  ordersOf: SharingKit['ordersOf'],
  { marks: drawn, ...picture }: ImageDocument,
  before?: ImageShared,
): ImageShared {
  const marks = withIds(drawn);
  const was = new Map(
    (before?.objects ?? []).flatMap(object => (object.t === 'm' ? [[object.id, object.order] as const] : [])),
  );
  const ids = marks.map(mark => `m.${mark.id}`);
  const orders = ordersOf(ids, was);
  return {
    objects: [
      { ...picture, id: 'd', t: 'd' },
      ...marks.map((mark, at): ImageObject => ({ ...mark, id: ids[at], t: 'm', order: orders[at] })),
    ],
  };
}

/* whether a document is to be written once before it is shared: one with something that has no id it can be shared by */
export const imageNeedsIds = (doc: ImageDocument): boolean =>
  withIds(doc.marks).some((mark, at) => mark.id !== doc.marks[at].id);
