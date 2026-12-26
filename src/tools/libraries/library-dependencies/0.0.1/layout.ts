/* Where everything of the diagram is: the cards in columns from where the program begins to what everything rests on,
   those that answer for one service together in a frame, and the lines between them along the gaps, each in a track of
   its own. A card a person moved stays where they put it, and its lines turn their corners to it as all others do.
   Nothing here draws. */
import { cardsOf, composed, compositionsOf, rowOf, type Cap, type Card, type Link, type Pick } from './composition';
import { bare, type Analysis } from './analysis';
import type { Level, Placed } from './kept';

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
const TRACK = 9;
/* how far the tracks stay off the cards on either side of a gap */
const CLEAR = 20;
const MARGIN = 24;

/* the width of a text as it is drawn, near enough: the rows are in a monospaced font */
const wide = (text: string, each: number): number => text.length * each;
function widthOf(card: Card, caps: readonly Cap[], rows: boolean): number {
  const widths = [
    wide(card.label, 7.4) + 20,
    ...caps.map(cap => wide(cap.label, 7.4) + 40 + (cap.key === undefined ? 0 : wide(cap.key, 6.6) + 16)),
    ...(rows ? card.takes.map(one => wide(one.name, 6.8) + wide(shown(one.type, one.many), 6.8) + 48) : []),
  ];
  return Math.round(Math.min(WIDEST, Math.max(LEAST, ...widths)) / 2) * 2;
}
/** What is taken, as a row shows it: its name without what it is in, and [] where all there is of it is taken. */
export const shown = (type: string, many?: boolean): string => bare(type) + (many ? '[]' : '');

/* a card alone, or a frame with its cards, which is placed as one */
interface Unit {
  readonly id: string;
  readonly cards: Card[];
  readonly caps: readonly Cap[];
  readonly all: boolean;
  readonly framed: boolean;
  width: number;
  height: number;
  rank: number;
  x: number;
  y: number;
  /* where a person put it */
  moved?: Spot;
}

/* what is linked in the whole of a program: every link of any of its compositions, with what is never used; or, by a
   choice of its switches, every link of the compositions that leaves open, with only what those use */
interface Whole {
  readonly cards: ReadonlyMap<string, Card>;
  readonly links: readonly Link[];
  /* the services of which several are used at the same time */
  readonly together: ReadonlySet<string>;
}
function wholeOf(analysis: Analysis, all: ReadonlyMap<string, Card>, only?: Pick): Whole {
  const links = new Map<string, Link>();
  const together = new Set<string>();
  const used = new Set<string>();
  for (const pick of compositionsOf(analysis.switches, only)) {
    const { links: theirs, used: here } = composed(analysis, all, pick, !only);
    here.forEach(id => used.add(id));
    const counts = new Map<string, number>();
    for (const one of theirs) {
      links.set(`${rowOf(one.from, one.row)}>${one.to}`, one);
      const each = rowOf(one.from, one.row);
      const count = (counts.get(each) ?? 0) + 1;
      counts.set(each, count);
      if (count > 1) {
        together.add(serviceOf(one));
      }
    }
  }
  const cards = only ? new Map([...all].filter(([id]) => used.has(id))) : all;
  return { cards, links: [...links.values()], together };
}
const serviceOf = (one: { readonly service: string; readonly key?: string }): string =>
  `${one.service}|${one.key ?? ''}`;

/* the cards that answer for the same service, by the first of them; a class that answers for two brings those of both
   together */
function groupsOf(cards: ReadonlyMap<string, Card>, links: readonly Link[]): Map<string, string[]> {
  const head = new Map<string, string>([...cards.keys()].map(id => [id, id]));
  const top = (id: string): string => {
    let at = id;
    for (let next = head.get(at); next !== undefined && next !== at; next = head.get(at)) {
      at = next;
    }
    return at;
  };
  const first = new Map<string, string>();
  const join = (row: string, id: string): void => {
    const held = first.get(row);
    if (held === undefined) {
      first.set(row, id);
    } else {
      head.set(top(id), top(held));
    }
  };
  for (const one of links) {
    /* what a row can get together, and what answers for a service at all */
    join(rowOf(one.from, one.row), one.to);
  }
  const groups = new Map<string, string[]>();
  for (const id of cards.keys()) {
    const at = top(id);
    groups.set(at, [...(groups.get(at) ?? []), id]);
  }
  return groups;
}

/* ---- the columns ------------------------------------------------------------------------------------------------ */

/* how far each unit is from where the program begins: one more than the furthest that leads to it; a link that closes
   a circle counts for nothing */
function rank(units: readonly Unit[], next: ReadonlyMap<Unit, readonly Unit[]>): void {
  const done = new Set<Unit>();
  const on = new Set<Unit>();
  const order: Unit[] = [];
  const forward = new Map<Unit, Unit[]>();
  const visit = (unit: Unit): void => {
    done.add(unit);
    on.add(unit);
    for (const to of next.get(unit) ?? []) {
      if (on.has(to)) {
        continue;
      }
      forward.set(unit, [...(forward.get(unit) ?? []), to]);
      if (!done.has(to)) {
        visit(to);
      }
    }
    on.delete(unit);
    order.push(unit);
  };
  for (const unit of units) {
    if (!done.has(unit)) {
      visit(unit);
    }
  }
  for (const unit of order.reverse()) {
    for (const to of forward.get(unit) ?? []) {
      to.rank = Math.max(to.rank, unit.rank + 1);
    }
  }
}

/* a place in a column: a unit, or a gap between units that a line to a later column goes through */
interface Slot {
  readonly unit?: Unit;
  /* what the line leads to, shared by every line to it */
  readonly way?: string;
  readonly height: number;
  y: number;
}
interface Edge {
  readonly from: Slot;
  readonly to: Slot;
  /* where on each it is, from the top */
  readonly out: number;
  readonly in: number;
}

const average = (values: readonly number[]): number => values.reduce((sum, one) => sum + one, 0) / values.length;

/* the order in the columns, by the middle of what each is linked with, there and back a few times */
function order(columns: Slot[][], edges: readonly Edge[]): void {
  const before = new Map<Slot, Edge[]>();
  const after = new Map<Slot, Edge[]>();
  for (const edge of edges) {
    before.set(edge.to, [...(before.get(edge.to) ?? []), edge]);
    after.set(edge.from, [...(after.get(edge.from) ?? []), edge]);
  }
  const stack = (column: readonly Slot[]): void => {
    let y = 0;
    for (const slot of column) {
      slot.y = y;
      y += slot.height + SIZES.gap;
    }
  };
  const sort = (column: Slot[], down: boolean): void => {
    const wants = new Map(
      column.map(slot => {
        const theirs = (down ? before : after).get(slot) ?? [];
        return [
          slot,
          theirs.length
            ? average(theirs.map(edge => (down ? edge.from.y + edge.out : edge.to.y + edge.in)))
            : slot.y + slot.height / 2,
        ];
      }),
    );
    column.sort((a, b) => (wants.get(a) ?? 0) - (wants.get(b) ?? 0));
    stack(column);
  };
  columns.forEach(stack);
  for (let turn = 0; turn < 6; turn++) {
    columns.slice(1).forEach(column => {
      sort(column, true);
    });
    columns
      .slice(0, -1)
      .reverse()
      .forEach(column => {
        sort(column, false);
      });
  }
  columns.slice(1).forEach(column => {
    sort(column, true);
  });
  /* then each as near to straight lines as its neighbours leave room for */
  for (let turn = 0; turn < 8; turn++) {
    const down = turn % 2 === 0;
    for (const column of down ? columns : [...columns].reverse()) {
      settle(column, slot => {
        const theirs = [
          ...(before.get(slot) ?? []).map(edge => edge.from.y + edge.out - edge.in),
          ...(after.get(slot) ?? []).map(edge => edge.to.y + edge.in - edge.out),
        ];
        return theirs.length ? average(theirs) : slot.y;
      });
    }
  }
}
/* moves the slots of a column to where they want to be, keeping their order and the gaps: those that would overlap
   share the middle of what they want */
function settle(column: readonly Slot[], wants: (slot: Slot) => number): void {
  const blocks: Array<{ slots: Slot[]; wants: number[]; y: number; height: number }> = [];
  for (const slot of column) {
    let block = { slots: [slot], wants: [wants(slot)], y: wants(slot), height: slot.height };
    for (let last = blocks.at(-1); last && last.y + last.height + SIZES.gap > block.y; last = blocks.at(-1)) {
      const down = last.height + SIZES.gap;
      const all = [...last.wants, ...block.wants.map(want => want - down)];
      block = { slots: [...last.slots, ...block.slots], wants: all, y: average(all), height: down + block.height };
      blocks.pop();
    }
    blocks.push(block);
  }
  for (const block of blocks) {
    let y = block.y;
    for (const slot of block.slots) {
      slot.y = y;
      y += slot.height + SIZES.gap;
    }
  }
}

/* ---- the lines --------------------------------------------------------------------------------------------------- */

const tenth = (value: number): number => Math.round(value * 10) / 10;
/* a line along its points with its corners rounded */
export function rounded(points: readonly Spot[], radius = 7): string {
  const way = points.filter((one, at) => !at || one.x !== points[at - 1].x || one.y !== points[at - 1].y);
  let d = `M${way[0].x} ${way[0].y}`;
  for (let at = 1; at < way.length - 1; at++) {
    const [before, here, after] = [way[at - 1], way[at], way[at + 1]];
    const inward = Math.hypot(here.x - before.x, here.y - before.y);
    const outward = Math.hypot(after.x - here.x, after.y - here.y);
    const r = Math.min(radius, inward / 2, outward / 2);
    const near = (to: Spot, length: number): string =>
      `${tenth(here.x + ((to.x - here.x) * r) / length)} ${tenth(here.y + ((to.y - here.y) * r) / length)}`;
    d += `L${near(before, inward)}Q${here.x} ${here.y} ${near(after, outward)}`;
  }
  const last = way[way.length - 1];
  return `${d}L${last.x} ${last.y}`;
}
/* where a line turns: at x, to go on at y */
interface Turn {
  readonly x: number;
  readonly y: number;
}
/** The points of a line that turns at tracks on its way. Of a line to or from a card a person moved, the tracks that are
    no longer between its two ends are left out; one that leads back goes around, at the height back. */
export function along(from: Spot, to: Spot, turns: readonly Turn[], back: number): Spot[] {
  const between = turns.filter(one => one.x >= from.x + TRACK && one.x <= to.x - TRACK);
  if (!between.length && to.x >= from.x + 2 * TRACK) {
    between.push({ x: Math.round((from.x + to.x) / 2), y: to.y });
  }
  if (!between.length) {
    between.push({ x: from.x + CLEAR, y: back }, { x: to.x - CLEAR, y: to.y });
  }
  const points = [from];
  between.forEach((turn, at) => {
    const y = at === between.length - 1 ? to.y : turn.y;
    points.push({ x: turn.x, y: points[points.length - 1].y }, { x: turn.x, y });
  });
  return [...points, to];
}
/* the height at which a line back passes: between what it links where there is room, else under both */
function backOf(from: Unit, to: Unit): number {
  const [high, low] = from.y <= to.y ? [from, to] : [to, from];
  const under = high.y + high.height;
  return Math.round(low.y - under >= TRACK ? (under + low.y) / 2 : Math.max(under, low.y + low.height) + SIZES.gap / 2);
}

/* ---- the whole --------------------------------------------------------------------------------------------------- */

const capsAt = (level: Level, card: Card): readonly Cap[] => (level === 'classes' ? [] : card.caps);
/* on the level of the interfaces a class shows only where nothing stands for it */
const bodyAt = (level: Level, card: Card): boolean => level !== 'interfaces' || !card.caps.length;
const heightOf = (level: Level, card: Card, caps: number): number =>
  caps * SIZES.cap +
  (bodyAt(level, card) ? SIZES.head : 0) +
  (level === 'interfaces' || !card.takes.length ? 0 : card.takes.length * SIZES.row + SIZES.pad);

/** Whether a person moved a card in the picture that is meant: the one with everything on a level, or the one with only
    what a choice uses. */
export const placedIn = (one: Placed, level: Level, only?: Pick): boolean =>
  one.level === level && pickKey(one.used) === pickKey(only);
const pickKey = (pick: Pick | undefined): string =>
  pick
    ? JSON.stringify(
        Object.keys(pick)
          .sort((a, b) => (a < b ? -1 : 1))
          .map(id => [id, pick[id]]),
      )
    : '';

/** The diagram of a program on a level, with every composition of it in one picture: what shows of it by the choices of a
    person is up to the view, so that nothing moves when they choose. With only, a choice of its switches, the picture has
    nothing but what that choice uses, as close together as if there were nothing else. */
export function laidOut(analysis: Analysis, level: Level, places: readonly Placed[] = [], only?: Pick): Laid {
  const { cards, links, together } = wholeOf(analysis, cardsOf(analysis), only);
  const groups = level === 'classes' ? new Map([...cards.keys()].map(id => [id, [id]])) : groupsOf(cards, links);
  const moved = new Map(places.filter(one => placedIn(one, level, only)).map(one => [one.card, one]));

  /* the units, those the program begins with first */
  const unitOf = new Map<string, Unit>();
  const units: Unit[] = [];
  for (const [id, ids] of groups) {
    const theirs = ids.flatMap(one => cards.get(one) ?? []);
    const framed = theirs.length > 1;
    const caps = [...new Map(theirs.flatMap(card => card.caps).map(cap => [serviceOf(cap), cap])).values()];
    const merged = framed && level === 'interfaces';
    const unit: Unit = {
      id,
      cards: theirs,
      caps,
      framed: framed && !merged,
      all: caps.some(cap => together.has(serviceOf(cap))),
      width: 0,
      height: 0,
      rank: 0,
      x: 0,
      y: 0,
      ...(moved.has(id) ? { moved: moved.get(id) } : {}),
    };
    const inner = Math.max(
      ...theirs.map(card => widthOf(card, merged ? caps : capsAt(level, card), level !== 'interfaces')),
    );
    if (merged) {
      unit.width = inner;
      unit.height = Math.max(1, caps.length) * SIZES.cap;
    } else if (framed) {
      unit.width = inner + 2 * SIZES.inside;
      unit.height =
        SIZES.frame * caps.length +
        theirs.reduce((sum, card) => sum + heightOf(level, card, 0) + SIZES.or, 0) -
        SIZES.or +
        2 * SIZES.inside;
    } else {
      unit.width = inner;
      unit.height = heightOf(level, theirs[0], capsAt(level, theirs[0]).length);
    }
    units.push(unit);
    ids.forEach(one => unitOf.set(one, unit));
  }
  units.sort((a, b) => Number(isRoot(b)) - Number(isRoot(a)));

  const within = insideOf(units, level);
  /* the lines: one for each thing taken, to the card that answers, or to the frame of those that do */
  const wanted = linesOf(links, unitOf, level);
  const next = new Map<Unit, Unit[]>();
  for (const line of wanted) {
    if (line.from !== line.to) {
      next.set(line.from, [...(next.get(line.from) ?? []), line.to]);
    }
  }
  rank(units, next);

  const columns: Slot[][] = [];
  const slotOf = new Map<Unit, Slot>();
  const column = (at: number): Slot[] => (columns[at] ??= []);
  for (const unit of units) {
    const slot: Slot = { unit, height: unit.height, y: 0 };
    slotOf.set(unit, slot);
    column(unit.rank).push(slot);
  }
  for (let at = 0; at < columns.length; at++) {
    column(at);
  }
  /* a line that passes a column goes through a slot of it, shared by all that lead to the same place */
  const passing = new Map<string, Slot>();
  const edges: Edge[] = [];
  const routes = new Map<Wanted, Slot[]>();
  for (const line of wanted) {
    const [from, to] = [slotOf.get(line.from), slotOf.get(line.to)];
    if (!from || !to || line.to.rank <= line.from.rank) {
      continue;
    }
    const out = outOf(line, within, level);
    const into = inOf(line, within);
    const way: Slot[] = [];
    for (let at = line.from.rank + 1; at < line.to.rank; at++) {
      const id = `${at}|${line.id}`;
      let slot = passing.get(id);
      if (!slot) {
        slot = { way: line.id, height: 0, y: 0 };
        passing.set(id, slot);
        column(at).push(slot);
      }
      way.push(slot);
    }
    routes.set(line, way);
    const stops = [from, ...way, to];
    stops.slice(1).forEach((stop, at) => {
      edges.push({ from: stops[at], to: stop, out: at ? 0 : out, in: stop === to ? into : 0 });
    });
  }
  order(columns, edges);

  /* the tracks of each gap, one for each place a line leads to there, and the columns as far apart as they need */
  const tracks = columns.map(() => new Map<string, { from: number[]; to: number }>());
  for (const [line, way] of routes) {
    const [from, to] = [slotOf.get(line.from), slotOf.get(line.to)];
    if (!from || !to) {
      continue;
    }
    const stops = [from.y + outOf(line, within, level), ...way.map(slot => slot.y), to.y + inOf(line, within)];
    stops.slice(1).forEach((y, at) => {
      const gap = tracks[line.from.rank + at];
      const held = gap.get(line.id) ?? { from: [], to: y };
      held.from.push(stops[at]);
      gap.set(line.id, held);
    });
  }
  const trackAt = tracks.map(gap => trackOrder(gap));
  let x = MARGIN;
  const gapAt: number[] = [];
  columns.forEach((slots, at) => {
    const width = Math.max(0, ...slots.map(slot => slot.unit?.width ?? 0));
    for (const slot of slots) {
      if (slot.unit) {
        slot.unit.x = x;
        slot.unit.y = slot.y;
      }
    }
    x += width;
    gapAt.push(x + CLEAR);
    x += 2 * CLEAR + Math.max(1, trackAt[at].size) * TRACK;
  });
  const top = Math.min(0, ...columns.flat().map(slot => slot.y));
  for (const slot of columns.flat()) {
    slot.y += MARGIN - top;
    if (slot.unit) {
      slot.unit.y = slot.y;
    }
  }
  for (const unit of units) {
    if (unit.moved) {
      unit.x = unit.moved.x;
      unit.y = unit.moved.y;
    }
  }

  const lines = wanted.map((line): Line => {
    const start = {
      x: line.from.x + (within.get(line.card)?.right ?? line.from.width),
      y: Math.round(line.from.y + outOf(line, within, level)),
    };
    const end = {
      x: line.to.x + (line.target ? (within.get(line.target)?.x ?? 0) : 0),
      y: Math.round(line.to.y + inOf(line, within)),
    };
    const way = routes.get(line);
    const turns = way
      ? [...way.map(slot => Math.round(slot.y)), end.y].map((y, at): Turn => {
          const gap = line.from.rank + at;
          return { x: Math.round(gapAt[gap] + (trackAt[gap].get(line.id) ?? 0) * TRACK), y };
        })
      : [];
    const d = rounded(along(start, end, turns, backOf(line.from, line.to)));
    return {
      id: `${rowOf(line.card, line.row)}>${line.id}`,
      from: line.card,
      row: line.row,
      to: line.target ?? line.to.id,
      cards: line.cards,
      d,
      end,
    };
  });

  const placed = new Map<string, PlacedCard>();
  const frames: Frame[] = [];
  for (const unit of units) {
    const spot = { x: Math.round(unit.x), y: Math.round(unit.y) };
    if (unit.framed) {
      frames.push({
        ...spot,
        id: unit.id,
        width: unit.width,
        height: unit.height,
        caps: unit.caps,
        all: unit.all,
        cards: unit.cards.map(card => card.id),
      });
    }
    const merged = level === 'interfaces' && unit.cards.length > 1;
    for (const card of merged ? unit.cards.slice(0, 1) : unit.cards) {
      const at = within.get(card.id);
      const caps = unit.framed ? [] : merged ? unit.caps : capsAt(level, card);
      placed.set(card.id, {
        card,
        x: spot.x + (at?.x ?? 0),
        y: spot.y + (at?.y ?? 0),
        width: unit.framed ? unit.width - 2 * SIZES.inside : unit.width,
        height: unit.framed ? heightOf(level, card, 0) : unit.height,
        ...(unit.framed ? { frame: unit.id } : {}),
        stands: merged ? unit.cards.map(one => one.id) : [card.id],
        caps,
        body: !merged && bodyAt(level, card),
        rows: level !== 'interfaces' && card.takes.length > 0,
      });
    }
  }
  return {
    level,
    width: Math.max(x, ...units.map(unit => unit.x + unit.width + MARGIN)),
    height: Math.max(0, ...units.map(unit => unit.y + unit.height)) + MARGIN,
    cards: placed,
    frames,
    lines,
  };
}
const isRoot = (unit: Unit): boolean => unit.cards.some(card => card.root !== undefined);

/* where in its unit a card is, and where its rows begin */
interface Inside extends Spot {
  readonly right: number;
  readonly rows: number;
  readonly caps: ReadonlyMap<string, number>;
}
function insideOf(units: readonly Unit[], level: Level): Map<string, Inside> {
  const within = new Map<string, Inside>();
  for (const unit of units) {
    let y = unit.framed ? SIZES.frame * unit.caps.length + SIZES.inside : 0;
    const middle = (caps: readonly Cap[], each: number): Map<string, number> =>
      new Map(caps.map((cap, at) => [serviceOf(cap), at * each + each / 2]));
    const merged = level === 'interfaces' && unit.cards.length > 1;
    for (const card of unit.cards) {
      const caps = unit.framed ? [] : merged ? unit.caps : capsAt(level, card);
      within.set(card.id, {
        x: unit.framed ? SIZES.inside : 0,
        y: merged ? 0 : y,
        right: unit.framed ? unit.width - SIZES.inside : unit.width,
        rows: (merged ? 0 : y) + caps.length * SIZES.cap + (merged || !bodyAt(level, card) ? 0 : SIZES.head),
        caps: unit.framed ? middle(unit.caps, SIZES.frame) : middle(caps, SIZES.cap),
      });
      y += heightOf(level, card, 0) + SIZES.or;
    }
  }
  return within;
}

interface Wanted {
  /* what it leads to, the same for all that lead there */
  readonly id: string;
  readonly from: Unit;
  readonly card: string;
  readonly row: number;
  readonly to: Unit;
  /* the one card of the frame it leads to, where it is one */
  readonly target?: string;
  readonly service: string;
  readonly cards: readonly string[];
}
function linesOf(links: readonly Link[], unitOf: ReadonlyMap<string, Unit>, level: Level): Wanted[] {
  const lines = new Map<string, Wanted & { cards: string[] }>();
  for (const link of links) {
    const [from, to] = [unitOf.get(link.from), unitOf.get(link.to)];
    if (!from || !to) {
      continue;
    }
    /* a row of a class leads once to each unit; on the level of the interfaces the rows are not told apart */
    const row = level === 'interfaces' ? 0 : link.row;
    const card = level === 'interfaces' ? from.cards[0].id : link.from;
    const id = `${rowOf(card, row)}>${to.id}|${level === 'classes' ? '' : serviceOf(link)}`;
    const held = lines.get(id);
    if (held) {
      if (!held.cards.includes(link.to)) {
        held.cards.push(link.to);
      }
    } else {
      lines.set(id, { id: '', from, card, row, to, service: serviceOf(link), cards: [link.to] });
    }
  }
  return (
    [...lines.values()]
      /* what a class of a service asks of that same service stays inside, where only the interfaces show */
      .filter(line => level !== 'interfaces' || line.from !== line.to)
      .map(line => {
        const target = line.to.framed && line.cards.length === 1 ? line.cards[0] : undefined;
        return { ...line, ...(target ? { target } : {}), id: `${line.to.id}|${target ?? line.service}` };
      })
  );
}
/* where on its unit a line leaves, and where on the one it leads to it arrives, from the top */
function outOf(line: Wanted, within: ReadonlyMap<string, Inside>, level: Level): number {
  const inside = within.get(line.card);
  return level === 'interfaces' || !inside
    ? line.from.height / 2
    : inside.rows + line.row * SIZES.row + SIZES.row / 2 + SIZES.pad / 2;
}
function inOf(line: Wanted, within: ReadonlyMap<string, Inside>): number {
  if (line.target) {
    return (within.get(line.target)?.y ?? 0) + SIZES.head / 2;
  }
  const inside = within.get(line.to.cards[0].id);
  return (
    inside?.caps.get(line.service) ?? [...(inside?.caps.values() ?? [])][0] ?? Math.min(SIZES.head, line.to.height) / 2
  );
}

/* the order of the tracks of a gap: what goes down turns later the higher it comes from, and what goes up the other way
   round, so that the lines cross each other as little as they can */
function trackOrder(
  gap: ReadonlyMap<string, { readonly from: readonly number[]; readonly to: number }>,
): Map<string, number> {
  const all = [...gap].map(([id, { from, to }]) => ({ id, to, down: to >= average(from), top: Math.min(...from) }));
  const down = all.filter(one => one.down).sort((a, b) => b.to - a.to);
  const up = all.filter(one => !one.down).sort((a, b) => a.to - b.to);
  return new Map([...up, ...down].map((one, at) => [one.id, at]));
}
