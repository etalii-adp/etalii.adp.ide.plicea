/* Designer: an SVG drawing (Peter, 2026-12-22). The drawing shows on its page as a browser draws it (paper.ts), over it
   what is selected with its handles (opened.tsx), and it is worked on as in the drawing programs people know:

   - with Select a click selects an element, Shift or Ctrl adds, a frame selects what it touches, and a drag moves what
     is selected; its handles resize it (Shift keeps its proportions, Alt its middle) and turn it (Shift in steps). A
     double click on a group goes into it, on a text types in it, and Escape goes back out;
   - with Points the points of a path, a line or a polygon are dragged, added and taken away;
   - the other entries of the Toolbox draw something new (primitives.ts, draw.ts), by a drag or a click;
   - the Edit menu copies, pastes and orders, the context menu groups, lines up and flips, and the Properties say and set
     the rest (properties.ts).

   Every change is made in the text of the file by splices (format/edit.ts), as one step of Undo, so everything it is not
   about stays as another program wrote it, and two people who share a drawing change it together as text (spec 102).
   What is wrong in the file, and what of it is not shown here, is listed in the Problems. */
import {
  type Collaborator,
  type Doing,
  type HeldSelect,
  type KeyScope,
  type MenuEntry,
  type Named,
  type Presence,
  type Shown,
  type Tool,
  type ToolboxGroup,
  pickedOf,
  toolBy,
} from '../../../../../core/client/portal/tool/kit';
import type { SvgBox } from '../document';
import { type RefObject, type VNode, h } from 'preact';
import { newEmptyFile } from '../disk/starter';
import { WAYS, drawsNew } from './toolbox';
import { readOf, saidOf } from './shared';
import { type SvgDocument, viewOf } from '../format/read';
import { present } from '../../../../../core/platform/present';
import { type Box, type Matrix, type Point, middleOf, onto } from '../format/matrix';
import { shapeAt } from './drawing/primitives';
import { addedShape } from '../format/edit';
import { without } from '../format/elements';
import { severalOf, sheetOf } from './drawing/sheet-of';
import { followElements, movedKey } from './follow';
import type { Segment } from '../format/path';
import type { Placed } from './drawing/paper';
import { type Handle, handleAt, handlesOf } from './operations';
import type { PathPoint } from '../format/path-points';

/* what an SVG drawing asks of a collaboration, for the document it shows (spec 102) */
export interface Together {
  offer: () => MenuEntry | null;
  presence: () => Presence | null;
  watch: (changed: () => void) => () => void;
  report: (what: Doing) => void;
  follow: (id: string | null) => void;
}
/* the props the template is drawn with */
export type SvgShown = Shown<SvgBox> & { together?: Together; groups: readonly ToolboxGroup[] };

/* the tool, drawn with the components of its template (opened.tsx), which hands them in with the Toolbox's groups, whose
   entries it draws */
export const viewWith = ({
  SvgDrawing,
  toolboxGroups,
}: {
  SvgDrawing: (props: SvgShown) => VNode;
  toolboxGroups: () => readonly ToolboxGroup[];
}): Tool =>
  toolBy(host => {
    const groups = toolboxGroups();
    return host.shell.editor<SvgBox>({
      text: true,
      View: given =>
        h(SvgDrawing, {
          ...given,
          groups,
          together: {
            offer: () => host.collaboration.offer(given.item),
            presence: () => host.collaboration.presence(given.item),
            watch: changed => host.collaboration.watch(given.item, changed),
            report: what => {
              host.collaboration.report(given.item, what);
            },
            follow: id => {
              host.collaboration.follow(given.item, id);
            },
          },
        }) as VNode,
      empty: () => ({ text: newEmptyFile() }),
      onto: 'the drawing',
      ways: WAYS,
      offers: groups,
      search: 'Search shapes',
      /* an entry that is double-clicked or dropped: where it was dropped, else in the middle of the page */
      add: (box, { entry, at, picked, item }) => {
        if (entry === 'image') {
          /* its file is chosen first, by the drawing that shows */
          setTimeout(() => {
            asksPicture.get(item.id)?.(at);
          });
          return picked;
        }
        if (!drawsNew(entry)) {
          return picked;
        }
        try {
          const root = readOf(box.text).document.root;
          const view = viewOf(present(root, 'the drawing'));
          const place = at ? fromPlane(view, at) : middleOf(view);
          const { shape, look } = shapeAt(entry, place, view);
          const done = addedShape(box.text, shape, look);
          box.text = done.text;
          return pickedOf(done.keys);
        } catch (error) {
          host.problems.failed(item, saidOf(error));
          return picked;
        }
      },
      follow: followElements,
      asks: true,
      selection: {
        all: doc => topKeys(readOf(doc.text).document),
        remove: (box, elements) => {
          box.text = without(box.text, elements);
        },
        several: severalOf,
      },
      sheet: sheetOf,
    });
  });
/* what has a person choose a picture for a drawing that shows, by its item: the place on its page, or its middle */
const asksPicture = new Map<string, (at?: Point) => void>();
/* says what asks for a picture in the drawing of an item */
export const asksPictureOf = (key: string, value: (at?: Point) => void): void => void asksPicture.set(key, value);
/* the drawing of an item is gone */
export const asksNoPicture = (key: string): boolean => asksPicture.delete(key);
/* the elements that lie on the drawing itself */
export const topKeys = (document: SvgDocument): string[] =>
  document.root?.children.filter(one => one.drawn).map(one => one.key) ?? [];

/* ---- the page ------------------------------------------------------------------------------------------------------- */

/* how large a drawing is shown before it is zoomed, by its larger side: an icon large enough to work on, and a plan small
   enough to have in sight */
const LEAST = 640;
const MOST = 2400;
/* The size of the page an SVG drawing is shown on, from its view box, and how much the view box is scaled for it. */
export function pageOf(view: Box): { width: number; height: number; k: number } {
  const side = Math.max(view.width, view.height);
  const k = Math.min(MOST, Math.max(LEAST, side)) / side;
  return { width: view.width * k, height: view.height * k, k };
}
export const fromPlane = (view: Box, at: Point): Point => {
  const { k } = pageOf(view);
  return { x: view.x + at.x / k, y: view.y + at.y / k };
};

/* what the page is drawn on, kept in this browser for all drawings */
export const GROUND = 'document-svg.ground';
export const GROUNDS = ['white', 'dark', 'checkered'] as const;
export type Ground = (typeof GROUNDS)[number];

/* the kind of what was copied, for the clipboard the tools share */
export const COPIED_OF = 'svg';
/* the largest picture that is put in a file, in bytes: it is written in its text */
const LARGEST = 4 * 1024 * 1024;

/* what is dragged: some elements by a matrix on the drawing, one by a matrix in its own units, or a point of a path */
export type Live =
  | { readonly keys: readonly string[]; readonly m: Matrix; readonly within: boolean }
  | { readonly key: string; readonly segments: readonly Segment[] };
/* what is typed in: a text of the drawing, or a new one at a place */
export interface Typing {
  readonly key?: string;
  readonly at: Point;
  readonly text: string;
}

/* Keeps the click that ends a drag from choosing anything. */
export function swallowClick(): void {
  const swallow = (event: Event): void => {
    event.stopPropagation();
    event.preventDefault();
  };
  addEventListener('click', swallow, { capture: true, once: true });
  setTimeout(() => {
    removeEventListener('click', swallow, true);
  }, 0);
}

/* no more boxes than this are laid over a drawing for what a frame selects */
export const MOST_BOXES = 3000;
export const ARROWS: Readonly<Record<string, readonly [number, number]>> = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
};
/* a command as a menu writes it, each word with a capital but the small ones */
export const titled = (label: string): string => label.replace(/\b[a-z]/g, letter => letter.toUpperCase());
/* what takes a place of a drawing to its page */
export const toPageMatrix = (view: Box, k: number): Matrix => ({
  a: k,
  b: 0,
  c: 0,
  d: k,
  e: -view.x * k,
  f: -view.y * k,
});
/* the handles of a frame, each with its place on the page */
export const pageHandles = (
  { box, matrix }: Placed,
  toPage: (at: Point) => Point,
): Array<{ handle: Handle; at: Point }> =>
  handlesOf(box).map(handle => ({ handle, at: toPage(onto(matrix, handleAt(box, handle))) }));
/* a picture of a file, as an address that holds its bytes, with its size */
export async function pictureOf(file: File): Promise<{ address: string; width: number; height: number }> {
  if (file.size > LARGEST) {
    throw new Error(`${file.name} is larger than 4 MB, which is too much to keep in a drawing. Make it smaller first.`);
  }
  const address = await new Promise<string>((done, refused) => {
    const reader = new FileReader();
    reader.addEventListener('load', () => {
      done(typeof reader.result === 'string' ? reader.result : '');
    });
    reader.addEventListener('error', () => {
      refused(new Error(`${file.name} could not be read.`));
    });
    reader.readAsDataURL(file);
  });
  const picture = new Image();
  picture.src = address;
  try {
    await picture.decode();
  } catch {
    throw new Error(`${file.name} is no picture that can be shown.`);
  }
  return { address, width: picture.naturalWidth || 300, height: picture.naturalHeight || 150 };
}

/* what SvgDrawing is drawn with (useSvgDrawing) */
export type DrawnSvgDrawing =
  | {
      stop: 0;
    }
  | {
      stop: 1;
      fault: string;
    }
  | {
      stop: 2;
      page: { width: number; height: number; k: number };
      ground: Ground;
      plane: RefObject<HTMLDivElement | null>;
      paper: RefObject<HTMLDivElement | null>;
      empty: boolean;
      boxes: Array<{ key: string; box: Box; band: boolean }>;
      corners: Point[] | undefined;
      handles: Array<{ handle: Handle; at: Point }>;
      turn: { from: Point; at: Point } | undefined;
      path:
        | {
            d: string;
            transform: string;
            points: Array<{
              place: Point;
              from: Point | undefined;
              marked: boolean;
              segment: number;
              part: 'to' | 'c1' | 'c2' | 'c';
              at: Point;
              of?: Point;
            }>;
          }
        | undefined;
      drawing: { d: string; transform: string } | undefined;
      starts: Point | undefined;
      typing: { text: string; place: Point; size: number } | null;
      group: { name: string; box: Box | undefined } | undefined;
      dragging: boolean;
      cursor: string | undefined;
      selecting: {
        ids: readonly string[];
        on: (element: string) => boolean;
        press: (element: string) => (event: PointerEvent) => void;
        band: (elements: readonly string[], adds: boolean) => void;
        key: (event: KeyboardEvent) => boolean;
      };
      band: (elements: readonly string[], adds: boolean) => void;
      unpick: () => void;
      canBand: boolean;
      shared: Presence | null;
      others: readonly Collaborator[];
      held: HeldSelect;
      keys: KeyScope;
      menu: (event: MouseEvent) => void;
      press: (event: PointerEvent) => void;
      pressHandle: (handle: Handle) => (event: PointerEvent) => void;
      pressTurn: (event: PointerEvent) => void;
      pressPoint: (one: PathPoint) => (event: PointerEvent) => void;
      takePoint: (segment: number) => void;
      doubled: (event: MouseEvent) => void;
      typed: (value: string) => void;
      leave: () => void;
      stopTyping: () => void;
      pointed: (event: PointerEvent) => void;
      away: () => void;
      looked: () => void;
      unfollow: (event: PointerEvent) => void;
      follow: (id: string | null) => void;
      pageBox: (key: string) => Box | undefined;
    };

/** What is dragged, by where that is now. */
export function movedLive(was: Live | null, at: Named['at']): Live | null {
  if (was && 'keys' in was) {
    const keys = was.keys.flatMap(key => at(key) ?? []);
    return keys.length ? { ...was, keys } : null;
  }
  return was && movedKey(was, at);
}
