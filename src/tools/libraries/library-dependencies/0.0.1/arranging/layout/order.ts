/* The order of the cards of a diagram in its columns, with as few crossings as it can. */
import { type Cap, type Card, type Link, type Pick, composed, compositionsOf, rowOf } from '../../composition';
import { CLEAR, SIZES, type Spot, TRACK } from '../layout';
import type { Analysis } from '../../analysis';
import type { Level, Placed } from '../../kept';
import { nth } from '../../../../../../core/platform/present';

/* a card alone, or a frame with its cards, which is placed as one */
export interface Unit {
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
  moved?: Spot | undefined;
}

/* what is linked in the whole of a program: every link of any of its compositions, with what is never used; or, by a
   choice of its switches, every link of the compositions that leaves open, with only what those use */
interface Whole {
  readonly cards: ReadonlyMap<string, Card>;
  readonly links: readonly Link[];
  /* the services of which several are used at the same time */
  readonly together: ReadonlySet<string>;
}
/* The size of a card with all it holds. */
export function wholeOf(analysis: Analysis, all: ReadonlyMap<string, Card>, only?: Pick): Whole {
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
export const serviceOf = (one: { readonly service: string; readonly key?: string }): string =>
  `${one.service}|${one.key ?? ''}`;

/* the cards that answer for the same service, by the first of them; a class that answers for two brings those of both
   together */
export function groupsOf(cards: ReadonlyMap<string, Card>, links: readonly Link[]): Map<string, string[]> {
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
export function rank(units: readonly Unit[], next: ReadonlyMap<Unit, readonly Unit[]>): void {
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
export interface Slot {
  readonly unit?: Unit;
  /* what the line leads to, shared by every line to it */
  readonly way?: string;
  readonly height: number;
  y: number;
}
export interface Edge {
  readonly from: Slot;
  readonly to: Slot;
  /* where on each it is, from the top */
  readonly out: number;
  readonly in: number;
}

export const average = (values: readonly number[]): number => values.reduce((sum, one) => sum + one, 0) / values.length;

/* the order in the columns, by the middle of what each is linked with, there and back a few times */
export function order(columns: Slot[][], edges: readonly Edge[]): void {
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
  const way = points.filter((one, at) => !at || one.x !== nth(points, at - 1).x || one.y !== nth(points, at - 1).y);
  let d = `M${nth(way, 0).x} ${nth(way, 0).y}`;
  for (let at = 1; at < way.length - 1; at++) {
    const [before, here, after] = [nth(way, at - 1), nth(way, at), nth(way, at + 1)];
    const inward = Math.hypot(here.x - before.x, here.y - before.y);
    const outward = Math.hypot(after.x - here.x, after.y - here.y);
    const r = Math.min(radius, inward / 2, outward / 2);
    const near = (to: Spot, length: number): string =>
      `${tenth(here.x + ((to.x - here.x) * r) / length)} ${tenth(here.y + ((to.y - here.y) * r) / length)}`;
    d += `L${near(before, inward)}Q${here.x} ${here.y} ${near(after, outward)}`;
  }
  const last = nth(way, way.length - 1);
  return `${d}L${last.x} ${last.y}`;
}
/* where a line turns: at x, to go on at y */
export interface Turn {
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
    points.push({ x: turn.x, y: nth(points, points.length - 1).y }, { x: turn.x, y });
  });
  return [...points, to];
}
/* the height at which a line back passes: between what it links where there is room, else under both */
export function backOf(from: Unit, to: Unit): number {
  const [high, low] = from.y <= to.y ? [from, to] : [to, from];
  const under = high.y + high.height;
  return Math.round(low.y - under >= TRACK ? (under + low.y) / 2 : Math.max(under, low.y + low.height) + SIZES.gap / 2);
}

/* ---- the whole --------------------------------------------------------------------------------------------------- */

export const capsAt = (level: Level, card: Card): readonly Cap[] => (level === 'classes' ? [] : card.caps);
/* on the level of the interfaces a class shows only where nothing stands for it */
export const bodyAt = (level: Level, card: Card): boolean => level !== 'interfaces' || !card.caps.length;
export const heightOf = (level: Level, card: Card, caps: number): number =>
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
