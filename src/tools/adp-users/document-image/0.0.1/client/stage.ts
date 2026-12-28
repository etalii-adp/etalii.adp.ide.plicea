/* The stage an image is worked with on: a canvas of Fabric.js over the room, which shows the document as it is handed one
   (show) and tells what a person did on it. What is selected is moved, scaled and turned by Fabric's own handles; the
   other gestures are taken here before Fabric hears of them: moving and zooming the view as on every canvas, drawing
   something, and drawing the box to crop to. */
import type { Box, Mark, MarkKind } from '../document';
import type { PlaneView, Point } from '../../../../../core/client/portal/tool/kit';
import type { Drawable } from './drawn';
import { type Size, arrowBetween, lineFor, penThrough, turnedSize } from '../format/operations';
import type { Fabric } from '../../../../libraries/library-image/0.0.1/client/public';

export const CROP = 'crop';
export const LEAST = 0.02;
export const MOST = 40;
/* the room left around the picture where all of it is shown, in pixels of the screen */
export const AROUND = 28;

export type Changed = Partial<Omit<Mark, 'id' | 'kind'>>;
type Drawn = Omit<Mark, 'id'>;
/* what the stage tells */
export interface StageSays {
  picked: (ids: readonly string[]) => void;
  /* what is selected was moved, scaled or turned */
  changed: (marks: ReadonlyArray<readonly [id: string, to: Changed]>) => void;
  /* something was drawn */
  drew: (mark: Drawn) => void;
  cropped: (box: Box) => void;
  /* a text was typed: one that is there already, by its id */
  wrote: (id: string, to: Changed & { text: string }) => void;
  viewed: (view: PlaneView) => void;
  /* where the pointer is on the picture */
  pointed: (at: Point | null) => void;
  /* a gesture ended */
  ended: () => void;
}
/* what is shown */
export interface Scene {
  readonly doc: Drawable;
  /* the picture file, where the page has it, and whether the stage draws it: the page itself shows one that moves */
  readonly picture?: HTMLImageElement | undefined;
  readonly draws: boolean;
  /* how large the picture is before it is turned */
  readonly size: Size;
  readonly selected: readonly string[];
  readonly way: string;
  readonly locked: boolean;
  /* the colour something new is drawn in */
  readonly colour: string;
}

/* a text that is typed in grows from its top left, rather than from its middle */
export function fromItsCorner(text: Fabric.Textbox): void {
  const { x, y } = text.getPointByOrigin('left', 'top');
  text.set({ originX: 'left', originY: 'top', left: x, top: y });
  text.setCoords();
}

/* the box between two places; with Shift held as wide as it is high */
export function between(from: Point, to: Point, even: boolean): Box {
  let [dx, dy] = [to.x - from.x, to.y - from.y];
  if (even) {
    const side = Math.max(Math.abs(dx), Math.abs(dy));
    [dx, dy] = [Math.sign(dx || 1) * side, Math.sign(dy || 1) * side];
  }
  return {
    x: Math.min(from.x, from.x + dx),
    y: Math.min(from.y, from.y + dy),
    width: Math.abs(dx),
    height: Math.abs(dy),
  };
}
/* an eighth of a turn, which an arrow points along with Shift held */
const EIGHTH = Math.PI / 4;
/* The settings a shape is drawn with. */
export function drawnBy(scene: Scene, from: Point, to: Point, places: readonly Point[], even: boolean): Drawn {
  const line = lineFor(turnedSize(scene.size, scene.doc.turn));
  const looks = { colour: scene.colour, line };
  if (scene.way === 'pen') {
    return { ...looks, kind: 'pen', ...penThrough(places.length > 1 ? places : [from, to]) };
  }
  if (scene.way === 'arrow') {
    const length = Math.hypot(to.x - from.x, to.y - from.y);
    const angle = Math.atan2(to.y - from.y, to.x - from.x);
    const way = even ? Math.round(angle / EIGHTH) * EIGHTH : angle;
    const end = { x: from.x + Math.cos(way) * length, y: from.y + Math.sin(way) * length };
    return { ...looks, kind: 'arrow', ...arrowBetween(from, end) };
  }
  const box = between(from, to, even);
  return {
    ...looks,
    kind: scene.way as MarkKind,
    x: box.x + box.width / 2,
    y: box.y + box.height / 2,
    width: Math.max(1, box.width),
    height: Math.max(1, box.height),
  };
}
