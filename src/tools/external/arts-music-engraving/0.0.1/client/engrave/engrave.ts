/* The engraver (etalii.adp spec 120, FR-018, FR-021, FR-023, research R4): a book of the model laid out on the pages
   of its paper. Each score's bars are spaced by duration and broken into systems as LilyPond's optimal breaker would;
   the staves of a system are set as far apart as what stands above and below them asks; systems fill pages from the
   title down, and a page is filled to its last line unless the paper asks it ragged. What comes out is the signs of
   every system at their places, which library-vexflow draws. */
import type { StaffSign, SystemSign } from '../../../../../libraries/library-vexflow/0.0.1/client/public';
import type { Sheet } from './paper';
import type { Headers } from '../../format/types';
import { positionOf } from './notation';

/* LilyPond's springs between the top lines of two staves of a system (staff-staff-spacing, and its
   staffgroup-staff-spacing between staves of different groups): the distance they keep where nothing presses them,
   and how readily they stretch. LilyPond's page breaker takes a system as one rod, so they are never squeezed. */
export const STAFF_DISTANCE = 9;
export const STAFF_STRETCH = 5;
export const GROUP_DISTANCE = 10.5;
export const GROUP_STRETCH = 9;
/* the same between the last staff of a system and the first of the next (system-system-spacing), and below the last
   system of a page (last-bottom-spacing) */
export const SYSTEM_LINES = 8;
export const SYSTEM_LEAST = 4;
export const SYSTEM_STRETCH = 60;
export const BOTTOM_STRETCH = 30;
/* the line LilyPond's default header (the page number) takes on every page but the first, with the padding below it
   (top-system-spacing), the least distance from the top of the page to the first top line, and the padding below the
   last system (last-bottom-spacing) */
export const PAGE_HEAD = 1.5 + 1;
export const PAGE_TOP = 4;
export const PAGE_FOOT = 1;
export const SYSTEM_GAP = 4;

/* how close the bottom of one staff and the top of the next come where they are drawn at the same place */
const closest = (upper: ReadonlyMap<number, number>, lower: ReadonlyMap<number, number>): number => {
  let most = 0;
  for (const [at, below] of upper) {
    most = Math.max(most, below + (lower.get(at) ?? 0));
  }
  for (const [at, above] of lower) {
    if (!upper.has(at)) {
      most = Math.max(most, above);
    }
  }
  return most;
};

export interface EngravedSystem {
  readonly sign: SystemSign;
  /* where the system's first top line is on its page, from the page's top, and its page's left */
  readonly x: number;
  readonly y: number;
  /* how far it reaches above its first top line and below it */
  readonly above: number;
  readonly below: number;
  readonly firstBar: number;
  readonly lastBar: number;
  /* the score of the book it is of, and whether a page turns after it */
  readonly score: number;
  readonly pageBreak: boolean;
  /* from its first top line to its last bottom line, and how far its first staff reaches up and its last down along
     it, so that the next system comes as close as LilyPond's skylines let it */
  readonly lines: number;
  readonly top: ReadonlyMap<number, number>;
  readonly bottom: ReadonlyMap<number, number>;
  /* how readily its staves stretch apart */
  readonly stretch: number;
}

export interface Title {
  readonly text: string;
  readonly x: number;
  readonly y: number;
  /* its size in staff spaces, and where it stands on its line */
  readonly size: number;
  readonly align: 'left' | 'center' | 'right';
  readonly italic?: boolean;
}

export interface EngravedPage {
  readonly number: number;
  readonly systems: EngravedSystem[];
  readonly titles: Title[];
}

export interface Engraved {
  readonly sheet: Sheet;
  readonly pages: EngravedPage[];
}

/* the titles of a book or a score, and how far down they reach */
export function titlesOf(headers: Headers, sheet: Sheet, top: number): { titles: Title[]; height: number } {
  const titles: Title[] = [];
  const middle = sheet.width / 2;
  let y = top;
  const line = (text: string | undefined, size: number, italic = false) => {
    if (!text) {
      return;
    }
    y += size;
    titles.push({ text, x: middle, y, size, align: 'center', italic });
    y += size * 0.4;
  };
  if (headers.dedication) {
    line(headers.dedication, 1.8, true);
  }
  line(headers.title, 3.6);
  line(headers.subtitle, 2.4);
  line(headers.subsubtitle, 2.0);
  if (headers.poet || headers.composer) {
    y += 2.2;
    if (headers.poet) {
      titles.push({ text: headers.poet, x: sheet.left, y, size: 2.0, align: 'left' });
    }
    if (headers.composer) {
      titles.push({ text: headers.composer, x: sheet.width - sheet.right, y, size: 2.0, align: 'right' });
    }
    y += 0.8;
  }
  if (headers.meter || headers.arranger) {
    y += 2.2;
    if (headers.meter) {
      titles.push({ text: headers.meter, x: sheet.left, y, size: 2.0, align: 'left' });
    }
    if (headers.arranger) {
      titles.push({ text: headers.arranger, x: sheet.width - sheet.right, y, size: 2.0, align: 'right' });
    }
    y += 0.8;
  }
  if (headers.piece || headers.opus) {
    y += 2.2;
    if (headers.piece) {
      titles.push({ text: headers.piece, x: sheet.left, y, size: 2.0, align: 'left' });
    }
    if (headers.opus) {
      titles.push({ text: headers.opus, x: sheet.width - sheet.right, y, size: 2.0, align: 'right' });
    }
    y += 0.8;
  }
  return { titles, height: titles.length ? y - top + 2 : 0 };
}

/* how far a staff of a system reaches above its top line and below its bottom line: over all of it, and along it, by
   stretches of SKYLINE staff spaces, so that staves come as close as what is drawn at the same place lets them, as
   LilyPond's skylines do */
export interface Extent {
  above: number;
  below: number;
  readonly aboveAt: Map<number, number>;
  readonly belowAt: Map<number, number>;
}
const SKYLINE = 2;
/* How far a system reaches above and below its staves. */
export function extentOf(sign: StaffSign): Extent {
  const extent: Extent = { above: 0, below: 0, aboveAt: new Map(), belowAt: new Map() };
  const clef = sign.clef ?? 'treble';
  for (const voice of sign.voices) {
    for (const note of voice) {
      if (note.rest || !note.pitches.length) {
        continue;
      }
      const places = note.pitches.map(pitch => positionOf({ step: pitch.step, octave: pitch.octave, alter: 0 }, clef));
      const high = (Math.max(...places) - 4) / 2;
      const low = (-4 - Math.min(...places)) / 2;
      let above = high + (note.stem === 'up' && note.log >= 1 ? 3.5 : 0.7);
      let below = low + (note.stem === 'down' && note.log >= 1 ? 3.5 : 0.7);
      /* an articulation sits a space and a bit beyond the note head, or beyond the stem where it is on the stem's
         side; words above the staff, about three spaces beyond the note */
      if (note.articulations?.some(one => one.above)) {
        above = Math.max(above, (note.stem === 'up' && note.log >= 1 ? high + 3.5 : high + 0.5) + 1.2, 1.2);
      }
      if (note.articulations?.some(one => !one.above)) {
        below = Math.max(below, (note.stem === 'down' && note.log >= 1 ? low + 3.5 : low + 0.5) + 1.2, 1.2);
      }
      if (note.texts?.some(one => one.above)) {
        above = Math.max(above, high + 3, 3);
      }
      if (note.dynamic || note.texts?.some(one => !one.above)) {
        below = Math.max(below, 3.5);
      }
      /* a line of lyrics keeps LilyPond's padding of 1.5 from the staff above it, and is about three spaces high */
      if (note.lyrics?.length) {
        below = Math.max(below, Math.max(low + 1, 1) + 1.5 + note.lyrics.length * 3);
      }
      extent.above = Math.max(extent.above, above);
      extent.below = Math.max(extent.below, below);
      /* a note's ink reaches about a staff space and a fifth along the staff, its head's width */
      for (let at = Math.floor(note.x / SKYLINE); at <= Math.floor((note.x + 1.2) / SKYLINE); at++) {
        extent.aboveAt.set(at, Math.max(extent.aboveAt.get(at) ?? 0, above));
        extent.belowAt.set(at, Math.max(extent.belowAt.get(at) ?? 0, below));
      }
    }
  }
  return extent;
}

export const nearest = (upper: Extent, lower: Extent): number => closest(upper.belowAt, lower.aboveAt);
