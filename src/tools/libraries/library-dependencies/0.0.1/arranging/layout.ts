/* Where everything of the diagram is: the cards in columns from where the program begins to what everything rests on,
   those that answer for one service together in a frame, and the lines between them along the gaps, each in a track of
   its own. A card a person moved stays where they put it, and its lines turn their corners to it as all others do.
   Nothing here draws. */
import type { Cap, Card } from '../composition';
import type { Level } from '../kept';
import { bare } from '../analysis';

export interface Spot {
  readonly x: number;
  readonly y: number;
}
export interface PlacedCard extends Spot {
  readonly card: Card;
  readonly width: number;
  readonly height: number;
  /* the frame it stands in */
  readonly frame?: string;
  /* the cards it stands for: itself, or, where only the interfaces show, all that answer for them */
  readonly stands: readonly string[];
  /* whether its caps, its class and what it takes show, on this level */
  readonly caps: readonly Cap[];
  readonly body: boolean;
  readonly rows: boolean;
}
export interface Frame extends Spot {
  readonly id: string;
  readonly width: number;
  readonly height: number;
  readonly caps: readonly Cap[];
  /* all of them are used together, or one of them */
  readonly all: boolean;
  readonly cards: readonly string[];
}
export interface Line {
  readonly id: string;
  readonly from: string;
  readonly row: number;
  /* a card, or a frame where what is taken is any or all of what is in it */
  readonly to: string;
  /* the cards it stands for */
  readonly cards: readonly string[];
  readonly d: string;
  /* the tip of its arrow */
  readonly end: Spot;
}
export interface Laid {
  readonly level: Level;
  readonly width: number;
  readonly height: number;
  readonly cards: ReadonlyMap<string, PlacedCard>;
  readonly frames: readonly Frame[];
  readonly lines: readonly Line[];
}

/* the sizes of the parts of a card, which view.css has too */
export const SIZES = { cap: 24, head: 40, row: 22, pad: 6, frame: 28, or: 18, gap: 24, inside: 10 } as const;
const [LEAST, WIDEST] = [170, 300];
export const TRACK = 9;
/* how far the tracks stay off the cards on either side of a gap */
export const CLEAR = 20;
export const MARGIN = 24;

/* the width of a text as it is drawn, near enough: the rows are in a monospaced font */
const wide = (text: string, each: number): number => text.length * each;
/* How wide a card is. */
export function widthOf(card: Card, caps: readonly Cap[], rows: boolean): number {
  const widths = [
    wide(card.label, 7.4) + 20,
    ...caps.map(cap => wide(cap.label, 7.4) + 40 + (cap.key === undefined ? 0 : wide(cap.key, 6.6) + 16)),
    ...(rows ? card.takes.map(one => wide(one.name, 6.8) + wide(shown(one.type, one.many), 6.8) + 48) : []),
  ];
  return Math.round(Math.min(WIDEST, Math.max(LEAST, ...widths)) / 2) * 2;
}
/** What is taken, as a row shows it: its name without what it is in, and [] where all there is of it is taken. */
export const shown = (type: string, many?: boolean): string => bare(type) + (many ? '[]' : '');
