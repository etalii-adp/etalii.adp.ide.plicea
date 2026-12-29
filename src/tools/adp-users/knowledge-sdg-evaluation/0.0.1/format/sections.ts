/* The sections of a document with the passages that are marked in each, so that an evaluation of two hundred passages is
   read a section at a time. They are the headings of the document; its pages, or its numbered paragraphs by tens, where
   it has none. Nothing of it is written: it is worked out from the document and the passages. */
import type { DeepReadonly } from '../../../../../core/platform/shapes';
import type { SdgDocument, SdgPassage } from '../document';
import { type Place, inOrder, placeOf } from './locate';
import { type Block, type Source, isHeading, squash } from './reading/source';

type Passage = DeepReadonly<SdgPassage>;
export interface Section {
  /* "root" for the document as a whole, "lost" for what is no longer in it, and s with its block for any other */
  readonly id: string;
  readonly name: string;
  readonly level: number;
  /* how many sections it is in, from 0 for the whole document */
  readonly depth: number;
  readonly block: number;
  /* the passages right in it, and all of them with those of the sections in it, in the order of the document */
  readonly own: Passage[];
  all: readonly Passage[];
  readonly kids: Section[];
}
interface Heading {
  readonly level: number;
  readonly name: string;
  readonly block: number;
}
/** A document with its sections and the passages in them. */
export interface Sectioned {
  readonly root: Section;
  readonly byId: ReadonlyMap<string, Section>;
  /* the section a passage is right in, by the id of the passage */
  readonly homes: ReadonlyMap<string, Section>;
  readonly places: ReadonlyMap<string, Place>;
}

/* more than this many blocks with a number of their own are a list of paragraphs, as those of a resolution */
const MANY_NUMBERED = 15;
const TEN = 10;
const headingsIn = (blocks: readonly Block[]): Heading[] =>
  blocks.flatMap((one, block) =>
    isHeading(one) ? [{ level: Number(one.kind.slice(1)), name: squash(one.text), block }] : [],
  );
/* the headings without the title of the document, where one stands alone at the top */
function withoutTitle(headings: Heading[]): Heading[] {
  const [title] = headings;
  if (headings.length === 1) {
    return [];
  }
  const alone = title && title.block < 3 && headings.filter(one => one.level <= title.level).length === 1;
  return alone ? headings.slice(1) : headings;
}
function pagesOf(blocks: readonly Block[]): Heading[] {
  const seen = new Set<number>();
  return blocks.flatMap((one, block) => {
    if (seen.has(one.page)) {
      return [];
    }
    seen.add(one.page);
    return [{ level: 1, name: `Page ${one.page}`, block }];
  });
}
function tensOf(blocks: readonly Block[]): Heading[] {
  const numbered = blocks.flatMap((one, block) => {
    const number = /^(\d{1,4})[.)]\s/.exec(one.text)?.[1];
    return number ? [{ number, block }] : [];
  });
  if (numbered.length <= MANY_NUMBERED) {
    return [];
  }
  return numbered.flatMap((one, at) => {
    const last = numbered[Math.min(numbered.length, at + TEN) - 1];
    return at % TEN || !last
      ? []
      : [{ level: 1, name: `Paragraphs ${one.number} to ${last.number}`, block: one.block }];
  });
}
/** The headings of a document, each with the block it is and how deep it lies. */
export function headingsOf({ blocks, pages }: Source): Heading[] {
  const own = withoutTitle(headingsIn(blocks));
  if (own.length) {
    return own;
  }
  return pages.length > 1 ? pagesOf(blocks) : tensOf(blocks);
}

const section = (id: string, heading: Heading, depth: number): Section => ({
  id,
  ...heading,
  depth,
  own: [],
  all: [],
  kids: [],
});
/* every passage of a section, once those of the sections in it are gathered */
function gather(one: Section): readonly Passage[] {
  one.all = [...one.own, ...one.kids.flatMap(gather)];
  return one.all;
}

/** The sections of a document with its passages in them; one section with all of them where the document is not read. */
export function sectionsOf(source: Source | undefined, doc: DeepReadonly<SdgDocument>): Sectioned {
  const root = section('root', { level: 0, name: 'Whole document', block: 0 }, 0);
  const byId = new Map([[root.id, root]]);
  const headings = source ? headingsOf(source) : [];
  const listed: Section[] = [];
  const open: Section[] = [root];
  for (const heading of headings) {
    while (open.length > 1 && (open.at(-1)?.level ?? 0) >= heading.level) {
      open.pop();
    }
    const made = section(`s${heading.block}`, heading, open.length);
    (open.at(-1) ?? root).kids.push(made);
    open.push(made);
    listed.push(made);
    byId.set(made.id, made);
  }
  const homes = new Map<string, Section>();
  const places = new Map<string, Place>();
  const lost = section('lost', { level: 1, name: 'No longer in the document', block: -1 }, 1);
  const found = doc.passages.map(passage => ({ passage, place: source && placeOf(source, passage) }));
  found.sort((a, b) => inOrder(a.place, b.place));
  for (const { passage, place } of found) {
    const home = !source ? root : place ? (listed.filter(one => one.block <= place.block).at(-1) ?? root) : lost;
    home.own.push(passage);
    homes.set(passage.id, home);
    if (place) {
      places.set(passage.id, place);
    }
  }
  if (lost.own.length) {
    root.kids.push(lost);
    byId.set(lost.id, lost);
  }
  gather(root);
  return { root, byId, homes, places };
}
