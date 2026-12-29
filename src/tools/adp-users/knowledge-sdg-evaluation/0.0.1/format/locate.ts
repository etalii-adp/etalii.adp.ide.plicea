/* Where the passages of an evaluation stand in its document now: each found again by what it says, and by what stands
   around it where the document says that more than once. A passage whose words were changed or taken out is nowhere. */
import { type PdfRange, locate } from '../../../../libraries/library-pdf-reader/0.0.1/public';
import type { DeepReadonly } from '../../../../../core/platform/shapes';
import type { SdgPassage } from '../document';
import type { Block, Source } from './reading/source';

export interface Place extends PdfRange {
  readonly page: number;
  /* the block it starts in */
  readonly block: number;
}
type Passage = DeepReadonly<SdgPassage>;

/** The block of a document that a place of a page is in. */
export function blockAt(blocks: readonly Block[], page: number, from: number): number {
  let [low, high] = [0, blocks.length - 1];
  while (low < high) {
    const middle = Math.ceil((low + high) / 2);
    const block = blocks[middle];
    if (block && (block.page > page || (block.page === page && block.from > from))) {
      high = middle - 1;
    } else {
      low = middle;
    }
  }
  return low;
}

/* how many letters two texts have the same, counted from an end of each */
function alike(one: string, other: string, back: boolean): number {
  const most = Math.min(one.length, other.length);
  let same = 0;
  while (same < most && (back ? one.at(-1 - same) === other.at(-1 - same) : one.charAt(same) === other.charAt(same))) {
    same++;
  }
  return same;
}
/* The place on one page that says exactly what a passage does, the one with the most alike around it. Most passages are
   found by this, which reads a long page once; the reader of the library compares letter by letter. */
function exactly(text: string, { quote, before = '', after = '' }: Passage): PdfRange | undefined {
  let best: (PdfRange & { like: number }) | undefined;
  for (let from = text.indexOf(quote); from >= 0; from = text.indexOf(quote, from + 1)) {
    const to = from + quote.length;
    const flat = (part: string): string => part.replace(/\s+/g, ' ').trim();
    const like =
      alike(flat(text.slice(Math.max(0, from - 60), from)), before.trim(), true) +
      alike(flat(text.slice(to, to + 60)), after.trim(), false);
    if (!best || like > best.like) {
      best = { from, to, like };
    }
  }
  return best && { from: best.from, to: best.to };
}
function find({ pages, blocks }: Source, passage: Passage): Place | undefined {
  if (!passage.quote.trim()) {
    return undefined;
  }
  const own = pages.find(page => page.number === (passage.page ?? 1));
  const there = own && exactly(own.text, passage);
  const found =
    own && there
      ? { page: own.number, ...there }
      : locate(pages, {
          page: passage.page ?? 1,
          quote: passage.quote,
          ...(passage.before === undefined ? {} : { before: passage.before }),
          ...(passage.after === undefined ? {} : { after: passage.after }),
        });
  return found && { ...found, block: blockAt(blocks, found.page, found.from) };
}

/* what was found in a document, kept as long as the document is */
const found = new WeakMap<Source, Map<string, Place | undefined>>();

/** Where a passage is in a document now; nowhere where the document no longer says it. */
export function placeOf(source: Source, passage: Passage): Place | undefined {
  let places = found.get(source);
  if (!places) {
    places = new Map();
    found.set(source, places);
  }
  const key = [passage.page, passage.quote, passage.before, passage.after].join('\n');
  if (!places.has(key)) {
    places.set(key, find(source, passage));
  }
  return places.get(key);
}
/** Two places in the order a person reads them; what is nowhere comes last. */
export const inOrder = (one: Place | undefined, other: Place | undefined): number =>
  one && other ? one.page - other.page || one.from - other.from : one ? -1 : other ? 1 : 0;
