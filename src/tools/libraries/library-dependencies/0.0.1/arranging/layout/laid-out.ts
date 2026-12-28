/* Where every card and line of a diagram of dependencies lies. */
import type { Analysis } from '../../analysis';
import type { Level, Placed } from '../../kept';
import { type Cap, type Link, type Pick, cardsOf, rowOf } from '../../composition';
import {
  CLEAR,
  type Frame,
  type Laid,
  type Line,
  MARGIN,
  type PlacedCard,
  SIZES,
  type Spot,
  TRACK,
  widthOf,
} from '../layout';
import {
  type Edge,
  type Slot,
  type Turn,
  type Unit,
  along,
  average,
  backOf,
  bodyAt,
  capsAt,
  groupsOf,
  heightOf,
  order,
  placedIn,
  rank,
  rounded,
  serviceOf,
  wholeOf,
} from './order';
import { nth } from '../../../../../../core/platform/present';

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
      unit.height = heightOf(level, nth(theirs, 0), capsAt(level, nth(theirs, 0)).length);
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
      edges.push({ from: nth(stops, at), to: stop, out: at ? 0 : out, in: stop === to ? into : 0 });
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
      const gap = nth(tracks, line.from.rank + at);
      const held = gap.get(line.id) ?? { from: [], to: y };
      held.from.push(nth(stops, at));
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
    x += 2 * CLEAR + Math.max(1, nth(trackAt, at).size) * TRACK;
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
          return { x: Math.round(nth(gapAt, gap) + (nth(trackAt, gap).get(line.id) ?? 0) * TRACK), y };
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
    const card = level === 'interfaces' ? nth(from.cards, 0).id : link.from;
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
  const inside = within.get(nth(line.to.cards, 0).id);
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
