/* The engraver (etalii.adp spec 120, FR-018, FR-021, FR-023, research R4): a book of the model laid out on the pages
   of its paper. Each score's bars are spaced by duration and broken into systems as LilyPond's optimal breaker would;
   the staves of a system are set as far apart as what stands above and below them asks; systems fill pages from the
   title down, and a page is filled to its last line unless the paper asks it ragged. What comes out is the signs of
   every system at their places, which library-vexflow draws. */
import type { Bravura, StaffSign, SystemSign } from '../../../library-vexflow/client/public';
import type { Book, Headers, ScoreMusic } from '../../model/types';
import { breaksOf, barWidth, openingWidth, statesOf, stretchFor, type State } from './breaking';
import { planOf, type Plan } from './columns';
import { positionOf } from './notation';
import { sheetOf, type Sheet } from './paper';
import { staffSign, startIds, syllablesOf } from './signs';

/* the least distance between the top lines of two staves of a system, and the room kept between systems */
export const STAFF_DISTANCE = 9;
export const SYSTEM_GAP = 4;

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
function titlesOf(headers: Headers, sheet: Sheet, top: number): { titles: Title[]; height: number } {
  const titles: Title[] = [];
  const middle = sheet.width / 2;
  let y = top;
  const line = (text: string | undefined, size: number, italic = false) => {
    if (!text) return;
    y += size;
    titles.push({ text, x: middle, y, size, align: 'center', italic });
    y += size * 0.4;
  };
  if (headers.dedication) line(headers.dedication, 1.8, true);
  line(headers.title, 3.6);
  line(headers.subtitle, 2.4);
  line(headers.subsubtitle, 2.0);
  if (headers.poet || headers.composer) {
    y += 2.2;
    if (headers.poet) titles.push({ text: headers.poet, x: sheet.left, y, size: 2.0, align: 'left' });
    if (headers.composer)
      titles.push({ text: headers.composer, x: sheet.width - sheet.right, y, size: 2.0, align: 'right' });
    y += 0.8;
  }
  if (headers.meter || headers.arranger) {
    y += 2.2;
    if (headers.meter) titles.push({ text: headers.meter, x: sheet.left, y, size: 2.0, align: 'left' });
    if (headers.arranger)
      titles.push({ text: headers.arranger, x: sheet.width - sheet.right, y, size: 2.0, align: 'right' });
    y += 0.8;
  }
  if (headers.piece || headers.opus) {
    y += 2.2;
    if (headers.piece) titles.push({ text: headers.piece, x: sheet.left, y, size: 2.0, align: 'left' });
    if (headers.opus) titles.push({ text: headers.opus, x: sheet.width - sheet.right, y, size: 2.0, align: 'right' });
    y += 0.8;
  }
  return { titles, height: titles.length ? y - top + 2 : 0 };
}

/* how far a staff of a system reaches above its top line and below its bottom line */
function extentOf(sign: StaffSign): { above: number; below: number } {
  let above = 0;
  let below = 0;
  const clef = sign.clef ?? 'treble';
  for (const voice of sign.voices)
    for (const note of voice) {
      if (note.rest || !note.pitches.length) continue;
      const places = note.pitches.map(pitch => positionOf({ step: pitch.step, octave: pitch.octave, alter: 0 }, clef));
      const high = (Math.max(...places) - 4) / 2;
      const low = (-4 - Math.min(...places)) / 2;
      above = Math.max(above, high + (note.stem === 'up' && note.log >= 1 ? 3.5 : 0.7));
      below = Math.max(below, low + (note.stem === 'down' && note.log >= 1 ? 3.5 : 0.7));
      if (note.articulations?.some(one => one.above) || note.texts?.some(one => one.above))
        above = Math.max(above, high + 4.5, 2.5);
      if (note.dynamic || note.texts?.some(one => !one.above)) below = Math.max(below, 3.5);
      if (note.lyrics?.length) below = Math.max(below, Math.max(low + 1, 1) + note.lyrics.length * 2.6);
    }
  return { above, below };
}

/* the width a staff's name takes at the left of a system */
const nameWidth = (name: string | undefined): number => (name ? name.length * 0.95 + 1.5 : 0);

/* engraves one score of a book into systems */
function systemsOf(score: ScoreMusic, index: number, sheet: Sheet, bravura: Bravura): EngravedSystem[] {
  const plan: Plan = planOf(score, bravura);
  if (!plan.bars.length || !plan.staves.length) return [];
  const states = statesOf(plan);
  const sung = syllablesOf(plan);
  const lineWidth = sheet.width - sheet.left - sheet.right;
  const names = plan.staves.map(
    staff => staff.staff.instrument ?? plan.groups.find(group => group.from === staff.index && group.name)?.name,
  );
  const shortNames = plan.staves.map(
    staff =>
      staff.staff.shortInstrument ??
      plan.groups.find(group => group.from === staff.index && group.shortName)?.shortName,
  );
  const firstIndent = Math.max(sheet.indent, ...names.map(nameWidth));
  const laterIndent = Math.max(0, ...shortNames.map(nameWidth));
  const widthOf = (line: number) => lineWidth - (line === 0 ? firstIndent : laterIndent);
  const lines = breaksOf(plan, states, widthOf, sheet.raggedLast, bravura);
  return lines.map((line, lineIndex): EngravedSystem => {
    const bars = plan.bars.slice(line.from, line.to);
    const lineStates = states.slice(line.from, line.to);
    const indent = lineIndex === 0 ? firstIndent : laterIndent;
    const opening: readonly State[] = lineStates[0]!;
    const showTime = line.from === 0 || bars[0]!.starts.size > 0;
    const start = openingWidth(opening, showTime, bravura);
    const last = lineIndex === lines.length - 1;
    const available = lineWidth - indent - start;
    let stretch = stretchFor(bars, available, bravura);
    if (last && (sheet.raggedLast || stretch > 1.6)) stretch = Math.min(stretch, sheet.raggedLast ? 1 : 1.6);
    const barX: number[] = [indent + start];
    for (const bar of bars) barX.push(barX.at(-1)! + barWidth(bar, stretch, bravura));
    const width = Math.min(lineWidth, barX.at(-1)!);
    const staves: StaffSign[] = [];
    let y = 0;
    let previous: { below: number } | undefined;
    let above = 0;
    plan.staves.forEach((staff, staffIndex) => {
      const name = lineIndex === 0 ? staff.staff.instrument : staff.staff.shortInstrument;
      const sign = staffSign(
        plan,
        staff,
        bars,
        barX,
        stretch,
        opening[staffIndex]!,
        lineStates.map(one => one[staffIndex]!),
        showTime,
        sung,
        bravura,
        0,
        name,
      );
      const extent = extentOf(sign);
      if (previous) y += Math.max(STAFF_DISTANCE, 4 + previous.below + extent.above + 1);
      else above = Math.max(extent.above, bars.some(bar => bar.above.length) ? 3 : 0);
      staves.push({ ...sign, y });
      previous = extent;
    });
    const groups = plan.groups.map(group => ({
      kind: group.kind,
      from: group.from,
      to: group.to,
      name: lineIndex === 0 ? group.name : group.shortName,
    }));
    if (staves.length > 1 && !groups.some(group => group.from === 0 && group.to === staves.length - 1))
      groups.unshift({ kind: 'bracket', from: 0, to: staves.length - 1, name: undefined });
    const sign: SystemSign = { width, left: indent, staves, groups, firstBar: bars[0]!.number };
    return {
      sign,
      x: sheet.left,
      y: 0,
      above,
      below: y + 4 + (previous?.below ?? 0),
      firstBar: bars[0]!.number,
      lastBar: bars.at(-1)!.number + bars.at(-1)!.numbers - 1,
      score: index,
      pageBreak: bars.at(-1)!.breakAfter === 'pageBreak',
    };
  });
}

/* what engraves one score of a book into systems: systemsOf itself, or one that keeps what it engraved, so that a
   score of the book that did not change is not engraved again */
export type SystemsOf = (score: ScoreMusic, index: number, engrave: () => EngravedSystem[]) => EngravedSystem[];

/* engraves a book on its paper: the systems of its scores, page by page, under its titles */
export function engrave(book: Book, bravura: Bravura, systemsFor: SystemsOf = (_, __, made) => made()): Engraved {
  startIds();
  const sheet = sheetOf(book.paper);
  const bottom = sheet.height - sheet.bottom;
  const pages: EngravedPage[] = [];
  let page: EngravedPage = { number: 1, systems: [], titles: [] };
  let y = sheet.top;
  const heading = titlesOf(book.headers, sheet, y);
  page.titles.push(...heading.titles);
  y += heading.height;
  const turn = () => {
    pages.push(page);
    page = { number: pages.length + 1, systems: [], titles: [] };
    y = sheet.top;
  };
  book.scores.forEach((score, index) => {
    const titled = index > 0 || !book.headers.title;
    const own = titled ? titlesOf(score.headers, sheet, y) : { titles: [], height: 0 };
    if (own.height && y + own.height > bottom - 10 && page.systems.length) turn();
    const placed = titled ? titlesOf(score.headers, sheet, y) : own;
    page.titles.push(...placed.titles);
    y += placed.height;
    for (const system of systemsFor(score, index, () => systemsOf(score, index, sheet, bravura))) {
      const top = y + system.above;
      if (top + system.below > bottom && page.systems.length) turn();
      const at = (page.systems.length ? y : Math.max(y, sheet.top)) + system.above;
      page.systems.push({ ...system, y: at });
      y = at + system.below + SYSTEM_GAP;
      if (system.pageBreak) turn();
    }
  });
  pages.push(page);
  if (!sheet.raggedBottom) for (const one of pages.slice(0, -1)) spread(one, bottom);
  return { sheet, pages };
}

/* the systems of a full page spread down to its last line */
function spread(page: EngravedPage, bottom: number): void {
  const systems = page.systems;
  if (systems.length < 2) return;
  const last = systems.at(-1)!;
  const room = bottom - (last.y + last.below);
  if (room <= 0) return;
  const each = Math.min(room / (systems.length - 1), 12);
  systems.forEach((system, index) => {
    (system as { y: number }).y += each * index;
  });
}
