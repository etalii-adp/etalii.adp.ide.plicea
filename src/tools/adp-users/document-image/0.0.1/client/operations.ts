/* What is done to an image while its page is open: turning, mirroring and cropping it, with what is drawn on it going
   along, and adding, changing and taking away what is drawn. Nothing here reads a file or draws. */
import { newShortGuid } from '../../../../../core/platform/ids';
import type { Box, Effect, ImageDocument, Mark, MarkKind, Turn } from '../document';
import { namesIn } from '../../../../../core/platform/fields';
import { nth } from '../../../../../core/platform/present';

export interface Size {
  readonly width: number;
  readonly height: number;
}

export const MARK_LABELS: Readonly<Record<MarkKind, string>> = {
  box: 'Rectangle',
  oval: 'Ellipse',
  arrow: 'Arrow',
  pen: 'Pen line',
  text: 'Text',
};
export const EFFECT_LABELS: Readonly<Record<Effect, string>> = {
  none: 'None',
  greyscale: 'Greyscale',
  sepia: 'Sepia',
  negative: 'Negative',
};
/* the colours something is drawn in, by their names; any other can be given as #rrggbb */
export const COLOURS = {
  red: '#e5322d',
  orange: '#f28c1d',
  yellow: '#f7d02c',
  green: '#2ea44f',
  blue: '#1f6feb',
  purple: '#8250df',
  black: '#000000',
  white: '#ffffff',
} as const;
export type ColourName = keyof typeof COLOURS;
export const COLOUR_NAMES = namesIn(COLOURS);
export const isColour = (colour: string): boolean => /^#[0-9a-f]{6}$/i.test(colour);
export const colourNamed = (colour: string): string => COLOUR_NAMES.find(name => COLOURS[name] === colour) ?? colour;

/* a number as the file keeps it, to a tenth of a pixel or a degree */
const tenth = (value: number): number => Math.round(value * 10) / 10 || 0;
const around = (angle: number): number => tenth(((angle % 360) + 360) % 360);

/** The size of the picture as it stands once it is turned, from the size its file has. */
export const turnedSize = ({ width, height }: Size, turn: Turn): Size =>
  turn % 180 ? { width: height, height: width } : { width, height };
/** What shows of the picture: what it is cropped to, or all of it. */
export const shownBox = (doc: Pick<ImageDocument, 'crop'>, size: Size): Box =>
  doc.crop ? { ...doc.crop } : { x: 0, y: 0, width: size.width, height: size.height };

/** How thick a line and how high a letter drawn on a picture is where nobody said: to be seen on a small picture and a
    large one alike. */
export const lineFor = ({ width, height }: Size): number => Math.max(2, Math.round(Math.max(width, height) / 250));
export const lettersFor = ({ width, height }: Size): number => Math.max(12, Math.round(Math.max(width, height) / 32));
/* how much longer the head of an arrow is than its line is thick, and how wide it spreads */
export const ARROW_HEAD = 4.5;
export const ARROW_SPREAD = 0.62;
/* how high a line of text is, in the height of its letters */
export const LINE_HEIGHT = 1.16;

function setAngle(mark: Mark, angle: number): void {
  const now = around(angle);
  if (now) {
    mark.angle = now;
  } else {
    delete mark.angle;
  }
}

/** Turns the picture a quarter, with the clock or against it, and what it is cropped to and what is drawn on it with it.
    size is the picture as it stood before. */
export function turnQuarter(doc: ImageDocument, { width, height }: Size, right: boolean): void {
  /* a mirrored picture that turns with the clock is one that turned against it before it was mirrored */
  doc.turn = ((doc.turn + (right === doc.mirrored ? 270 : 90)) % 360) as Turn;
  const placed = (x: number, y: number): [number, number] => (right ? [height - y, x] : [y, width - x]);
  if (doc.crop) {
    const { x, y, width: wide, height: high } = doc.crop;
    const [across, down] = right ? [height - y - high, x] : [y, width - x - wide];
    doc.crop = { x: across, y: down, width: high, height: wide };
  }
  for (const mark of doc.marks) {
    const [x, y] = placed(mark.x, mark.y);
    [mark.x, mark.y] = [tenth(x), tenth(y)];
    setAngle(mark, (mark.angle ?? 0) + (right ? 90 : -90));
  }
}

/** Mirrors the picture, left for right or top for bottom, with what is drawn on it; a text on it still reads. */
export function mirror(doc: ImageDocument, { width, height }: Size, upsideDown: boolean): void {
  doc.mirrored = !doc.mirrored;
  if (upsideDown) {
    doc.turn = ((doc.turn + 180) % 360) as Turn;
  }
  if (doc.crop) {
    if (upsideDown) {
      doc.crop.y = height - doc.crop.y - doc.crop.height;
    } else {
      doc.crop.x = width - doc.crop.x - doc.crop.width;
    }
  }
  for (const mark of doc.marks) {
    if (upsideDown) {
      mark.y = tenth(height - mark.y);
    } else {
      mark.x = tenth(width - mark.x);
    }
    /* an arrow points along its width, so mirrored left for right it points the other way */
    setAngle(mark, (mark.kind === 'arrow' && !upsideDown ? 180 : 0) - (mark.angle ?? 0));
    if (mark.points) {
      mark.points = mark.points.map((share, at) => (at % 2 === (upsideDown ? 1 : 0) ? 1 - share : share)).map(shareOf);
    }
  }
}

/** Crops the picture to a box, in whole pixels and no further than the picture goes; nothing, or all of the picture, takes
    the crop away. Answers whether anything of the picture was in the box. */
export function crop(doc: ImageDocument, size: Size, to?: Box): boolean {
  if (!to) {
    delete doc.crop;
    return true;
  }
  const [left, top] = [Math.max(0, Math.round(to.x)), Math.max(0, Math.round(to.y))];
  const right = Math.min(size.width, Math.round(to.x + to.width));
  const bottom = Math.min(size.height, Math.round(to.y + to.height));
  if (right <= left || bottom <= top) {
    return false;
  }
  if (left === 0 && top === 0 && right === size.width && bottom === size.height) {
    delete doc.crop;
  } else {
    doc.crop = { x: left, y: top, width: right - left, height: bottom - top };
  }
  return true;
}

/** Adds something that is drawn, in front of the rest, and answers its id. */
export function addMark(doc: ImageDocument, given: Omit<Mark, 'id'>): string {
  const id = newShortGuid();
  doc.marks.push({ id, ...tidy(given) });
  return id;
}
const shareOf = (share: number): number => Math.round(share * 10_000) / 10_000;
/* its members in one order and as the file keeps them, without what says nothing */
function tidy(mark: Omit<Mark, 'id'>): Omit<Mark, 'id'> {
  const angle = around(mark.angle ?? 0);
  return {
    kind: mark.kind,
    x: tenth(mark.x),
    y: tenth(mark.y),
    width: tenth(mark.width),
    height: tenth(mark.height),
    ...(angle ? { angle } : {}),
    colour: mark.colour,
    ...(mark.line === undefined ? {} : { line: tenth(mark.line) }),
    ...(mark.filled ? { filled: true } : {}),
    ...(mark.text === undefined ? {} : { text: mark.text }),
    ...(mark.size === undefined ? {} : { size: tenth(mark.size) }),
    ...(mark.points ? { points: mark.points.map(shareOf) } : {}),
  };
}
/** Gives something that is drawn other members, and leaves the rest of it as it is. */
export function changeMark(doc: ImageDocument, id: string, to: Partial<Omit<Mark, 'id' | 'kind'>>): void {
  const at = doc.marks.findIndex(mark => mark.id === id);
  if (at >= 0) {
    const { id: _, ...was } = nth(doc.marks, at);
    doc.marks[at] = { id, ...tidy({ ...was, ...to }) };
  }
}
/* Takes away the marks with these ids. */
export function removeMarks(doc: ImageDocument, ids: readonly string[]): void {
  doc.marks = doc.marks.filter(mark => !ids.includes(mark.id));
}
/** Puts what is drawn in front of all the rest, or behind it. */
export function restack(doc: ImageDocument, ids: readonly string[], front: boolean): void {
  const moved = doc.marks.filter(mark => ids.includes(mark.id));
  const rest = doc.marks.filter(mark => !ids.includes(mark.id));
  doc.marks = front ? [...rest, ...moved] : [...moved, ...rest];
}

/** An arrow from one place to another. */
export const arrowBetween = (
  from: { x: number; y: number },
  to: { x: number; y: number },
): Pick<Mark, 'x' | 'y' | 'width' | 'height' | 'angle'> => ({
  x: (from.x + to.x) / 2,
  y: (from.y + to.y) / 2,
  width: Math.hypot(to.x - from.x, to.y - from.y),
  height: 0,
  angle: (Math.atan2(to.y - from.y, to.x - from.x) * 180) / Math.PI,
});
/** The line of a pen through places of the picture. */
export function penThrough(
  places: ReadonlyArray<{ x: number; y: number }>,
): Pick<Mark, 'x' | 'y' | 'width' | 'height' | 'points'> {
  const [across, down] = [places.map(place => place.x), places.map(place => place.y)];
  /* reduce rather than Math.min(...): a long line has more places than a call takes */
  const least = (list: readonly number[]): number => list.reduce((a, b) => Math.min(a, b), Infinity);
  const most = (list: readonly number[]): number => list.reduce((a, b) => Math.max(a, b), -Infinity);
  const [left, top] = [least(across), least(down)];
  const [width, height] = [most(across) - left, most(down) - top];
  return {
    x: left + width / 2,
    y: top + height / 2,
    width,
    height,
    points: places.flatMap(({ x, y }) => [width ? (x - left) / width : 0, height ? (y - top) / height : 0]),
  };
}

/** Whether nothing was done to the picture but, perhaps, drawing on it. */
export const asItIs = (doc: Pick<ImageDocument, 'turn' | 'mirrored' | 'crop' | 'adjust' | 'effect'>): boolean =>
  !doc.turn &&
  !doc.mirrored &&
  !doc.crop &&
  doc.effect === 'none' &&
  !doc.adjust.brightness &&
  !doc.adjust.contrast &&
  !doc.adjust.saturation;
