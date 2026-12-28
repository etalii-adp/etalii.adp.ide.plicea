/* The file of a PDF document as it is read, and the text under the pointer. */
import {
  type OpenPdf,
  type PdfBox,
  type PdfPage,
  type PdfPiece,
  type PdfRange,
  boxesOf,
  openPdf,
  rangeAt,
  trimmed,
} from '../../../../libraries/library-pdf-reader/0.0.1/client/public';
import type { Item, Presence, ToolHost } from '../../../../../core/client/portal/tool/kit';
import { useEffect, useState } from 'preact/hooks';
import type { PassageKind } from '../document';
import type { RefObject } from 'preact';
import { nth } from '../../../../../core/platform/present';

/* a file as it is read: the file, the text of the pages read so far, by their places, and whether that is all */
export interface Reading {
  readonly path: string;
  readonly file?: OpenPdf;
  readonly pages: ReadonlyArray<PdfPage | undefined>;
  readonly done: boolean;
  readonly failed?: boolean;
  /* why a guest of a collaboration was not sent it, as the host says */
  readonly refused?: string;
}

/* Reads the PDF file a document names, and the text of its pages one after another: those with a passage first, so that a
   link to one finds it soon. Another name reads another file, and the file is let go when the tool is left. */
export function useFile(host: ToolHost, item: Item, path: string, marked: readonly number[]): Reading {
  const [reading, setReading] = useState<Reading>({ path, pages: [], done: false });
  useEffect(() => {
    let left = false as boolean;
    const isLeft = (): boolean => left;
    let file: OpenPdf | undefined;
    setReading({ path, pages: [], done: false });
    if (!path) {
      return;
    }
    const read = async (): Promise<void> => {
      const opened = await openPdf(await host.hierarchy.bytes(item, path));
      if (left) {
        opened.close();
        return;
      }
      file = opened;
      const pages: Array<PdfPage | undefined> = opened.sizes.map(() => undefined);
      const say = (done: boolean): void => {
        setReading({ path, file: opened, pages: [...pages], done });
      };
      say(false);
      const all = opened.sizes.map((_, at) => at + 1);
      const order = [...all.filter(page => marked.includes(page)), ...all.filter(page => !marked.includes(page))];
      let said = performance.now();
      for (const [at, page] of order.entries()) {
        const text = await opened.text(page);
        if (isLeft()) {
          return;
        }
        pages[page - 1] = text;
        /* said once the pages with a passage are read, and then a few times a second */
        if (at + 1 === order.length || at + 1 === new Set(marked).size || performance.now() - said > 300) {
          said = performance.now();
          say(at + 1 === order.length);
        }
      }
    };
    read().catch((error: unknown) => {
      if (!left) {
        const refused = host.service.forGuest && error instanceof Error ? { refused: error.message } : {};
        setReading({ path, pages: [], done: true, failed: true, ...refused });
      }
    });
    return () => {
      left = true;
      file?.close();
    };
  }, [item.id, path]);
  return reading.path === path ? reading : { path, pages: [], done: false };
}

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

/* where a passage is on the pages now */
export interface Placed {
  readonly id: string;
  readonly at: number;
  readonly name: string;
  readonly page: number;
  readonly range: PdfRange;
  readonly boxes: readonly PdfBox[];
  /* where its link icon goes: after its last word, or in the margin beside that line where more text follows on it */
  readonly end: { readonly x: number; readonly y: number };
}
/* the room a link icon takes in the margin, in points */
const ICON = 12;
/* where the link icon of a passage goes, beside those that are there already */
export function endOf(
  page: PdfPage,
  range: PdfRange,
  boxes: readonly PdfBox[],
  there: readonly Placed[],
): Placed['end'] {
  const last = boxes[boxes.length - 1];
  if (!last) {
    return { x: 0, y: 0 };
  }
  const y = last.y + last.height / 2;
  const paragraph = rangeAt(page.paragraphs, range.from) ?? range;
  const lines = boxesOf(page, paragraph, measured);
  const line = lines.find(box => y > box.y && y < box.y + box.height && box.x + box.width > last.x + last.width + 2);
  let x = line ? Math.max(...lines.map(box => box.x + box.width)) : last.x + last.width;
  while (there.some(one => one.page === page.number && Math.abs(one.end.y - y) < 4 && Math.abs(one.end.x - x) < 6)) {
    x += ICON;
  }
  return { x, y };
}
/* how a person looks at the document in this browser: the zoom, null for fitted to the width */
export interface Look {
  readonly zoom: number | null;
  readonly top: number;
}

/* the page an element is on, and where on it a place of the window is, in points */
export function pointAt(
  clientX: number,
  clientY: number,
): { page: number; x: number; y: number; sheet: HTMLElement } | null {
  const sheet = document.elementsFromPoint(clientX, clientY).find(one => one.classList.contains('pd-sheet'));
  if (!(sheet instanceof HTMLElement)) {
    return null;
  }
  const box = sheet.getBoundingClientRect();
  const scale = Number(sheet.dataset.scale) || 1;
  return { page: Number(sheet.dataset.page), x: (clientX - box.left) / scale, y: (clientY - box.top) / scale, sheet };
}
/* the letter of a page at a place on it, or the nearest of the line there; nothing beside the text */
export function letterAt(page: PdfPage, x: number, y: number): number | undefined {
  const near = (piece: PdfPiece): boolean =>
    y >= piece.base - piece.size * 1.05 &&
    y <= piece.base + piece.size * 0.4 &&
    x >= piece.x - piece.size * 0.6 &&
    x <= piece.x + piece.width + piece.size * 0.6;
  const piece = page.pieces.filter(one => one.text.trim()).find(near);
  if (!piece) {
    /* between the lines of a paragraph it is the paragraph's all the same */
    return undefined;
  }
  const share = Math.max(0, Math.min(0.999, (x - piece.x) / (piece.width || 1)));
  return piece.from + Math.floor(share * piece.text.length);
}

/* the text a person selected on a page: its stretch, of the page the selection starts on */
export function selectedText(
  room: HTMLElement | null,
  pages: Reading['pages'],
): { page: PdfPage; range: PdfRange } | null {
  const selection = getSelection();
  if (!room || !selection || selection.isCollapsed || !selection.rangeCount) {
    return null;
  }
  const range = selection.getRangeAt(0);
  if (!room.contains(range.startContainer) && !room.contains(range.endContainer)) {
    return null;
  }
  const spans = [...room.querySelectorAll<HTMLElement>('.pd-text [data-from]')].filter(span =>
    range.intersectsNode(span),
  );
  const sheet = spans[0]?.closest<HTMLElement>('.pd-sheet');
  const page = pages[Number(sheet?.dataset.page) - 1];
  if (!sheet || !page) {
    return null;
  }
  const own = spans.filter(span => sheet.contains(span));
  const [start, end] = [nth(own, 0), nth(own, own.length - 1)];
  const from = Number(start.dataset.from) + (start.contains(range.startContainer) ? range.startOffset : 0);
  const to = Number(end.dataset.from) + (end.contains(range.endContainer) ? range.endOffset : end.textContent.length);
  const found = trimmed(page.text, { from, to });
  return found.to > found.from ? { page, range: found } : null;
}

/* ---- the view ---------------------------------------------------------------------------------------------------- */

/* what Pdf is drawn with (usePdf) */
export interface DrawnPdf {
  file: OpenPdf | undefined;
  pages: ReadonlyArray<PdfPage | undefined>;
  done: boolean;
  failed: boolean;
  refused: string | undefined;
  choosing: boolean;
  leaveChoosing: (() => void) | undefined;
  setPdf: (pdf: string) => void;
  passages: ReadonlyArray<{
    readonly id: string;
    readonly name: string;
    readonly page: number;
    readonly quote: string;
    readonly before?: string;
    readonly after?: string;
    readonly kind: PassageKind;
  }>;
  placed: readonly Placed[];
  room: RefObject<HTMLDivElement | null>;
  scale: number;
  zoom: number;
  zoomTo: (to: number | null) => void;
  inSight: number;
  scrolled: () => void;
  goToPage: (page: number) => void;
  selected: string[];
  marking: string | null;
  hovered: { page: number; range: PdfRange } | null;
  moved: (event: PointerEvent) => void;
  left: () => void;
  clicked: (event: MouseEvent) => void;
  menu: (event: MouseEvent) => void;
  copied: (event: ClipboardEvent) => void;
  words: string;
  look: (text: string) => void;
  found: Array<PdfRange & { page: number }>;
  foundAt: number;
  goToFound: (at: number, places?: Array<PdfRange & { page: number }>) => void;
  findBox: RefObject<HTMLInputElement | null>;
  keys: { fields: boolean; keys: (event: KeyboardEvent) => boolean };
  shared: Presence | null;
  follow: (id: string | null) => void;
  up: (() => void) | undefined;
}
