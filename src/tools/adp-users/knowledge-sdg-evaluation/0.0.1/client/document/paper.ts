/* The document of an evaluation on the page: which words are marked, which are selected or under the pointer, and where
   along the whole of it the passages are. A piece of its text says where it starts on its page (data-from), whether it
   is drawn as text or lies over a page of a PDF file, so that a selection is read the same way in both. */
import {
  type OpenPdf,
  type PdfBox,
  type PdfPage,
  type PdfRange,
  boxesOf,
} from '../../../../../libraries/library-pdf-reader/0.0.1/client/public';
import { rangeAt, trimmed } from '../../../../../libraries/library-pdf-reader/0.0.1/client/public';
import type { DeepReadonly } from '../../../../../../core/platform/shapes';
import type { SdgPassage } from '../../document';
import type { Place } from '../../format/locate';
import type { Block, Source } from '../../format/reading/source';
import type { Section } from '../../format/sections';
import type { Weighed } from '../../format/weighing';

export type Passage = DeepReadonly<SdgPassage>;
export type Stretch = PdfRange & { readonly page: number };

/* how wide a text is in the letters its spans are drawn in, for the place of a letter in a piece */
let ruler: CanvasRenderingContext2D | null | undefined;
export const measured = (text: string): number => {
  if (ruler === undefined) {
    ruler = document.createElement('canvas').getContext('2d');
    if (ruler) {
      ruler.font = '20px sans-serif';
    }
  }
  return ruler ? ruler.measureText(text).width : text.length;
};

/** Which colour a passage is marked in: what it does, or that it helps one target and hinders another. */
export function toneOf(passage: string, { byPassage }: Weighed): string {
  const verdicts = byPassage.get(passage) ?? [];
  const does = (direction: string): boolean => verdicts.some(one => one.direction === direction);
  if (does('for') && does('against')) {
    return 'both';
  }
  return does('against') ? 'against' : does('for') ? 'for' : verdicts.length ? 'named' : 'bare';
}

/** A piece of a block: its text, where that starts, and the passages it is part of, the shortest first. */
export interface Piece {
  readonly from: number;
  readonly text: string;
  readonly passages: readonly string[];
}
export interface Marked {
  readonly id: string;
  readonly place: Place;
}
/** The pieces a block is drawn in, cut where a passage starts or ends. */
export function piecesOf(block: Block, marks: readonly Marked[]): Piece[] {
  const [start, end] = [block.from, block.from + block.text.length];
  const here = marks.filter(({ place }) => place.page === block.page && place.from < end && place.to > start);
  const cuts = new Set([start, end]);
  for (const { place } of here) {
    cuts.add(Math.max(start, place.from));
    cuts.add(Math.min(end, place.to));
  }
  const sorted = [...cuts].sort((a, b) => a - b);
  return sorted.slice(0, -1).map((from, i) => {
    const to = sorted[i + 1] ?? end;
    return {
      from,
      text: block.text.slice(from - start, to - start),
      passages: here
        .filter(({ place }) => place.from <= from && place.to >= to)
        .sort((a, b) => a.place.to - a.place.from - (b.place.to - b.place.from))
        .map(one => one.id),
    };
  });
}

const spanOf = (node: Node | null): HTMLElement | null =>
  (node instanceof Element ? node : (node?.parentElement ?? null))?.closest<HTMLElement>('[data-from]') ?? null;
const pageOf = (element: Element): number => Number(element.closest<HTMLElement>('[data-page]')?.dataset.page ?? 0);
const placeIn = (span: HTMLElement, node: Node, offset: number): number =>
  Number(span.dataset.from) + (node.nodeType === Node.TEXT_NODE ? offset : offset ? span.textContent.length : 0);

/** The words a person selected in the document: a stretch of the page the selection starts on. */
export function selectedIn(room: HTMLElement | null, source: Source | undefined): Stretch | null {
  const selection = getSelection();
  if (!room || !source || !selection || selection.isCollapsed || !selection.rangeCount) {
    return null;
  }
  const range = selection.getRangeAt(0);
  const spans = [...room.querySelectorAll<HTMLElement>('[data-from]')].filter(span => range.intersectsNode(span));
  const [start] = spans;
  if (!start) {
    return null;
  }
  const page = pageOf(start);
  const end = spans.filter(span => pageOf(span) === page).at(-1) ?? start;
  const text = source.pages.find(one => one.number === page);
  if (!text) {
    return null;
  }
  const from = start.contains(range.startContainer)
    ? placeIn(start, range.startContainer, range.startOffset)
    : Number(start.dataset.from);
  const to = end.contains(range.endContainer)
    ? placeIn(end, range.endContainer, range.endOffset)
    : Number(end.dataset.from) + end.textContent.length;
  const found = trimmed(text.text, { from, to });
  return found.to > found.from ? { page, ...found } : null;
}

/* the letter of the document under a point of the window */
function letterAt(x: number, y: number): { page: number; at: number } | null {
  const range = document.caretPositionFromPoint(x, y);
  const span = range && spanOf(range.offsetNode);
  return span ? { page: pageOf(span), at: placeIn(span, range.offsetNode, range.offset) } : null;
}
/** The sentence and the paragraph under a point of the window; nothing beside the text. */
export function underPoint(
  source: Source | undefined,
  x: number,
  y: number,
): { sentence?: Stretch; paragraph?: Stretch } {
  const letter = letterAt(x, y);
  const page = letter && source?.pages.find(one => one.number === letter.page);
  if (!page) {
    return {};
  }
  const [sentence, paragraph] = [rangeAt(page.sentences, letter.at), rangeAt(page.paragraphs, letter.at)];
  return {
    ...(sentence ? { sentence: { page: page.number, ...sentence } } : {}),
    ...(paragraph ? { paragraph: { page: page.number, ...paragraph } } : {}),
  };
}

/** How far down the whole of the document a place is, from 0 to 100. */
export function downTo({ pages, type }: Source, place: Place): number {
  const at = pages.findIndex(one => one.number === place.page);
  const page = pages[at];
  if (!page) {
    return 0;
  }
  const [box] = type === 'pdf' ? boxesOf(page, place, measured) : [];
  const within = box ? box.y / page.height : place.from / Math.max(1, page.text.length);
  return ((at + within) / pages.length) * 100;
}

/** A passage on a page of a PDF file: the boxes of its lines, and how far down its note stands beside the page. */
export interface OnPage {
  readonly passage: Passage;
  readonly boxes: readonly PdfBox[];
  readonly top: number;
}
/* the room a note takes beside a page: its name, and its verdicts a few to a row */
const NOTE = 28;
const CHIPS = 22;
const CHIPS_IN_ROW = 4;
/** The passages of a page of a PDF file with where their notes stand, none over another. */
export function notesOn(
  page: PdfPage,
  marks: ReadonlyArray<Marked & { passage: Passage }>,
  scale: number,
  at: Weighed,
): OnPage[] {
  let free = 0;
  return marks
    .filter(one => one.place.page === page.number)
    .sort((a, b) => a.place.from - b.place.from)
    .map(({ passage, place }) => {
      const boxes = boxesOf(page, place, measured);
      const top = Math.max(free, (boxes[0]?.y ?? 0) * scale);
      free = top + NOTE + Math.ceil((at.byPassage.get(passage.id)?.length ?? 0) / CHIPS_IN_ROW) * CHIPS;
      return { passage, boxes, top };
    });
}

/* what each kind of block is drawn as */
export const TAGS = {
  h1: 'h1',
  h2: 'h2',
  h3: 'h3',
  h4: 'h4',
  p: 'p',
  li: 'div',
  quote: 'blockquote',
  pre: 'pre',
} as const;
/* stands in where the document is no PDF file, so that a page of one is never drawn */
export const NO_FILE: OpenPdf = {
  sizes: [],
  text: () => Promise.reject(new Error('no file')),
  draw: () => ({ done: Promise.resolve(false), cancel: () => undefined }),
  close: () => undefined,
};
/** The sections the outline lists: those of the first two levels that have a heading. */
export const flat = (section: Section): Section[] =>
  section.kids.flatMap(kid => (kid.depth <= 2 && kid.block >= 0 ? [kid, ...flat(kid)] : []));
/** Where a box of a page is drawn, as a style. */
export const placedAt = (box: PdfBox, scale: number): string =>
  `left:${(box.x * scale).toFixed(1)}px;top:${(box.y * scale).toFixed(1)}px;width:${(box.width * scale).toFixed(1)}px;height:${(box.height * scale).toFixed(1)}px`;
