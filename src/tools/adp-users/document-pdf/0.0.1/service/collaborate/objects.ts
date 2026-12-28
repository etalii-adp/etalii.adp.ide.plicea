/* A PDF document as a shared document (spec 102): the PDF file it shows is one object, and each passage another, known by
   its id, so that two participants who mark two passages at once both keep theirs. Each passage keeps its place in the
   list by a number (collaborate's order). Nothing here draws. */
import { newShortGuid } from '../../../../../../core/platform/ids';
import type { Lines, Shared, SharingKit } from '../../../../../ide/ide-collaboration/0.0.1/public';
import { PASSAGE_KINDS, type Passage, type PdfDocument } from '../../document';
import { nth } from '../../../../../../core/platform/present';

/* the document itself, and a passage (`p.` and its id) with the number of its place in the list */
export type PdfObject =
  { id: 'd'; t: 'd'; pdf: string } | ({ id: string; t: 'p'; order: number } & Omit<Passage, 'id'>);
export type PdfShared = Shared<PdfObject>;
type PassageObject = Extract<PdfObject, { t: 'p' }>;

/* an id a passage may have, short enough that it is one of the protocol with what tells what it is */
const ID = /^\S{1,60}$/;
const MOST_TEXT = 100_000;
const KEYS = {
  d: ['id', 't', 'pdf'],
  p: ['id', 't', 'order', 'name', 'page', 'quote', 'before', 'after', 'kind'],
} as const;
const isText = (value: unknown): value is string => typeof value === 'string' && value.length <= MOST_TEXT;
const isNumber = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value);

/* an object as one line: its members in one order, so that the same object is the same line */
function lineOf(object: PdfObject): string {
  const line: Record<string, unknown> = {};
  for (const key of KEYS[object.t]) {
    const value = (object as Record<string, unknown>)[key];
    if (value !== undefined) {
      line[key] = value;
    }
  }
  return JSON.stringify(line);
}
/* the object a line holds, where it is one a PDF document can hold */
function objectOf(text: string): PdfObject | undefined {
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    return undefined;
  }
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return undefined;
  }
  const object = value as Record<string, unknown>;
  const t = object.t;
  if (t !== 'd' && t !== 'p') {
    return undefined;
  }
  if (Object.keys(object).some(key => !(KEYS[t] as readonly string[]).includes(key))) {
    return undefined;
  }
  if (t === 'd') {
    return object.id === 'd' && isText(object.pdf) ? (object as PdfObject) : undefined;
  }
  const valid =
    typeof object.id === 'string' &&
    object.id.startsWith('p.') &&
    ID.test(object.id.slice(2)) &&
    isNumber(object.order) &&
    isNumber(object.page) &&
    isText(object.name) &&
    isText(object.quote) &&
    (object.before === undefined || isText(object.before)) &&
    (object.after === undefined || isText(object.after)) &&
    (PASSAGE_KINDS as readonly unknown[]).includes(object.kind);
  return valid ? (object as PdfObject) : undefined;
}
export const PDF_LINES: Lines<PdfObject> = { lineOf, objectOf };

/* what a passage holds beside its id, its members in their order and none it leaves out */
const membersOf = (passage: Omit<Passage, 'id'>): Omit<Passage, 'id'> => ({
  name: passage.name,
  page: passage.page,
  quote: passage.quote,
  ...(passage.before !== undefined ? { before: passage.before } : {}),
  ...(passage.after !== undefined ? { after: passage.after } : {}),
  kind: passage.kind,
});

/* the document, made of its objects */
export function pdfDocOf(shared: PdfShared): PdfDocument {
  const passages = shared.objects
    .filter((object): object is PassageObject => object.t === 'p')
    .sort((a, b) => a.order - b.order);
  return {
    pdf: shared.objects.find(object => object.t === 'd')?.pdf ?? '',
    passages: passages.map((passage): Passage => ({ id: passage.id.slice(2), ...membersOf(passage) })),
  };
}

/* the passages with an id for each that has none it can be shared by, or one that a passage before it has */
function withIds(passages: readonly Passage[]): Passage[] {
  const taken = new Set<string>();
  return passages.map(passage => {
    const id = ID.test(passage.id) && !taken.has(passage.id) ? passage.id : newShortGuid();
    taken.add(id);
    return { ...passage, id };
  });
}

/* the objects of a document a person changed, keeping the numbers of the passages that kept their places */
export function pdfSharedOf(ordersOf: SharingKit['ordersOf'], doc: PdfDocument, before?: PdfShared): PdfShared {
  const passages = withIds(doc.passages);
  const was = new Map(
    (before?.objects ?? []).flatMap(object => (object.t === 'p' ? [[object.id, object.order] as const] : [])),
  );
  const ids = passages.map(passage => `p.${passage.id}`);
  const orders = ordersOf(ids, was);
  return {
    objects: [
      { id: 'd', t: 'd', pdf: doc.pdf },
      ...passages.map((passage, at): PdfObject => ({
        id: nth(ids, at),
        t: 'p',
        order: nth(orders, at),
        ...membersOf(passage),
      })),
    ],
  };
}

/* whether a document is to be written once before it is shared: one with a passage that has no id it can be shared by */
export const pdfNeedsIds = (doc: PdfDocument): boolean =>
  withIds(doc.passages).some((passage, at) => passage.id !== nth(doc.passages, at).id);

export const isPdfDocument = (value: unknown): value is PdfDocument =>
  typeof value === 'object' &&
  value !== null &&
  typeof (value as PdfDocument).pdf === 'string' &&
  Array.isArray((value as PdfDocument).passages);
