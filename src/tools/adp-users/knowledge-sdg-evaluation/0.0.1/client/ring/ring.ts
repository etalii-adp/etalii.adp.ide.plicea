/* Where everything of the Ring is: every target has a stretch of it, a goal that is open takes 150 of the 360 degrees,
   and the passages stand in the middle, never more than twelve cards. Where there are more, the sections of the document
   stand there instead, each opening into what is in it, and their lines are gathered by goal. */
import type { DeepReadonly } from '../../../../../../core/platform/shapes';
import type { Point } from '../../../../../../core/client/portal/tool/kit';
import type { Direction, SdgDocument } from '../../document';
import { GOALS, targetOf } from '../../format/goals';
import type { Section, Sectioned } from '../../format/sections';
import type { State, Verdict, Weighed } from '../../format/weighing';
import type { Passage } from '../document/paper';

export const SIZE = { width: 1290, height: 790 } as const;
export const MIDDLE: Point = { x: 645, y: 395 };
/* how far from the middle the ring starts and ends, and the numbers of the goals stand */
export const INNER = 290;
export const OUTER = 332;
export const NUMBERS = 360;
const LABELS = 390;
const ROUND = Math.PI * 2;
const OPEN = (ROUND * 150) / 360;
const GAP = 0.9;

export type Angles = Readonly<Record<string, readonly [from: number, to: number]>>;
/** The stretch of every target, with a goal open (or none, 0), turned so that the open one is at the right. */
export function anglesOf(open: number): Angles {
  const rest = GOALS.reduce((sum, goal) => sum + (goal.number === open ? 0 : goal.targets.length) + GAP, 0);
  const unit = (ROUND - (open ? OPEN : 0)) / rest;
  const angles: Record<string, readonly [number, number]> = {};
  let [at, middle] = [0, 0];
  for (const goal of GOALS) {
    const wide = goal.number === open ? OPEN / goal.targets.length : unit;
    const start = at;
    for (const target of goal.targets) {
      angles[target.number] = [at, at + wide];
      at += wide;
    }
    middle = goal.number === open ? (start + at) / 2 : middle;
    at += GAP * unit;
  }
  const turn = open ? Math.PI / 2 - middle : 0;
  return Object.fromEntries(Object.entries(angles).map(([target, [a, b]]) => [target, [a + turn, b + turn]]));
}
/** The angles between two of them, the short way round: from none (0) to all (1) of it. */
export function between(from: Angles, to: Angles, share: number): Angles {
  const targets = Object.keys(to);
  const drift = targets.reduce((sum, one) => sum + (from[one]?.[0] ?? 0) - (to[one]?.[0] ?? 0), 0) / targets.length;
  const turns = Math.round(drift / ROUND) * ROUND;
  const eased = 1 - (1 - share) ** 3;
  return Object.fromEntries(
    targets.map(target => {
      const [a0, a1] = from[target] ?? [0, 0];
      const [b0, b1] = to[target] ?? [0, 0];
      return [target, [a0 + (b0 + turns - a0) * eased, a1 + (b1 + turns - a1) * eased]];
    }),
  );
}
export const pointAt = (angle: number, radius: number): Point => ({
  x: MIDDLE.x + radius * Math.sin(angle),
  y: MIDDLE.y - radius * Math.cos(angle),
});
const said = ({ x, y }: Point): string => `${x.toFixed(1)} ${y.toFixed(1)}`;
export const sector = (from: number, to: number, inner: number, outer: number): string =>
  `M${said(pointAt(from, inner))}A${inner} ${inner} 0 0 1 ${said(pointAt(to, inner))}L${said(pointAt(to, outer))}A${outer} ${outer} 0 0 0 ${said(pointAt(from, outer))}Z`;
export const midOf = (angles: Angles, target: string): number => {
  const [from, to] = angles[target] ?? [0, 0];
  return (from + to) / 2;
};
/** The middle of the stretch of a goal. */
export function midOfGoal(angles: Angles, number: number): number {
  const targets = GOALS[number - 1]?.targets ?? [];
  return ((angles[targets[0]?.number ?? '']?.[0] ?? 0) + (angles[targets.at(-1)?.number ?? '']?.[1] ?? 0)) / 2;
}

/* ---- the cards in the middle --------------------------------------------------------------------------------- */

/** A card in the middle: one passage, or a section or a run of sections with the passages in it. */
export interface Node {
  readonly id: string;
  readonly name: string;
  readonly passage?: Passage;
  readonly all: readonly Passage[];
  /* what a run holds, or the section it is */
  readonly run?: readonly Node[];
  readonly section?: Section;
}
export type Card = Node & Point & { readonly width: number; readonly height: number };
export const FEW = 12;
const nodeOf = (passage: Passage): Node => ({ id: passage.id, name: passage.name, passage, all: [passage] });
const nodeOfSection = (section: Section): Node => ({ id: section.id, name: section.name, all: section.all, section });

/** What opens out of a card: its passages, or the sections in it, gathered in runs where even those are many. */
export function insideOf(node: Node): readonly Node[] {
  if (node.all.length <= FEW) {
    return node.all.map(nodeOf);
  }
  const inside = node.run ?? [
    ...(node.section?.own ?? []).map(nodeOf),
    ...(node.section?.kids ?? []).filter(kid => kid.all.length).map(nodeOfSection),
  ];
  const [only] = inside;
  if (inside.length === 1 && only && !only.passage) {
    return insideOf(only);
  }
  if (inside.length <= FEW) {
    return inside;
  }
  const size = Math.ceil(inside.length / FEW);
  return Array.from({ length: Math.ceil(inside.length / size) }, (_, at): Node => {
    const run = inside.slice(at * size, (at + 1) * size);
    const [first, last] = [run[0], run.at(-1)];
    return run.length === 1 && first
      ? first
      : {
          id: `${node.id}~${at}`,
          name: `${first?.name ?? ''} to ${last?.name ?? ''}`,
          run,
          all: run.flatMap(one => one.all),
        };
  });
}
/** The cards that were opened one in the other, from the whole document down, as far as they are still there. */
export function pathOf({ root }: Sectioned, ids: readonly string[]): readonly Node[] {
  let node = nodeOfSection(root);
  const path = [node];
  for (const id of ids) {
    const next = insideOf(node).find(one => one.id === id && !one.passage);
    if (!next) {
      break;
    }
    node = next;
    path.push(node);
  }
  return path;
}
/** The path that brings a passage out as a card of its own. */
export function pathTo(sections: Sectioned, passage: string): string[] {
  const path: string[] = [];
  let node: Node | undefined = nodeOfSection(sections.root);
  while (node) {
    const inside = insideOf(node);
    if (inside.some(one => one.passage?.id === passage)) {
      return path;
    }
    node = inside.find(one => one.all.some(each => each.id === passage));
    if (node) {
      path.push(node.id);
    }
  }
  return [];
}
const CARD = { width: 160, height: 56 } as const;
/** The cards where they stand, in rows around the middle. */
export function placed(nodes: readonly Node[]): Card[] {
  const across = nodes.length < 3 ? Math.max(1, nodes.length) : nodes.length < 5 ? 2 : 3;
  const rows = Math.ceil(nodes.length / across);
  return nodes.map((node, at) => {
    const row = Math.floor(at / across);
    const inRow = row === rows - 1 ? nodes.length - row * across : across;
    return {
      ...node,
      ...CARD,
      x: MIDDLE.x + ((at % across) - (inRow - 1) / 2) * 168,
      y: MIDDLE.y + (row - (rows - 1) / 2) * (rows > 3 ? 84 : 100),
    };
  });
}
/* where a line to a point leaves a card */
function edgeOf(card: Card, to: Point): Point {
  const [dx, dy] = [to.x - card.x, to.y - card.y];
  const share = Math.min(
    (card.width / 2 + 3) / Math.max(0.01, Math.abs(dx)),
    (card.height / 2 + 3) / Math.max(0.01, Math.abs(dy)),
    1,
  );
  return { x: card.x + dx * share, y: card.y + dy * share };
}

/* ---- the lines ----------------------------------------------------------------------------------------------- */

/** A line from a card to the ring: one verdict, or those of a section on one goal or target, gathered. */
export interface Bond {
  readonly key: string;
  readonly card: Card;
  readonly direction: Direction;
  readonly verdicts: readonly Verdict[];
  readonly target?: string;
  readonly goal: number;
  readonly path: string;
  readonly width: number;
  readonly proposed: boolean;
}
const SPREAD = { for: -0.03, against: 0.03, named: 0 } as const;
/* what a verdict of a target is drawn as: where on its stretch, one after another */
export function sharesOf(
  target: string,
  { byTarget }: Weighed,
): Array<Pick<Verdict, 'direction' | 'substance' | 'proposed'>> {
  const shown = new Map<string, Verdict>();
  for (const one of byTarget.get(target) ?? []) {
    const key = `${one.direction} ${one.substance ?? ''}`;
    const had = shown.get(key);
    if (!had || (had.proposed && !one.proposed)) {
      shown.set(key, one);
    }
  }
  return [...shown.values()];
}
/** The lines from the cards to the ring. */
export function bondsOf(cards: readonly Card[], at: Weighed, angles: Angles, open: number): Bond[] {
  const pathFrom = (card: Card, angle: number): string => {
    const [end, bend] = [pointAt(angle, INNER - 3), pointAt(angle, INNER * 0.78)];
    return `M${said(edgeOf(card, bend))}Q${said(bend)} ${said(end)}`;
  };
  return cards.flatMap(card => {
    const verdicts = card.all.flatMap(passage => at.byPassage.get(passage.id) ?? []);
    if (card.passage) {
      return verdicts.map((one): Bond => {
        const shares = sharesOf(one.target, at);
        const place = shares.findIndex(s => s.direction === one.direction && s.substance === one.substance);
        const [from, to] = angles[one.target] ?? [0, 0];
        const angle = from + ((to - from) * (Math.max(0, place) + 0.5)) / Math.max(1, shares.length);
        return {
          key: one.id,
          card,
          direction: one.direction,
          verdicts: [one],
          target: one.target,
          goal: targetOf(one.target)?.goal ?? 0,
          path: pathFrom(card, angle),
          width: one.direction === 'named' ? 1.5 : one.substance === 'fully' ? 3 : 1.8,
          proposed: !!one.proposed,
        };
      });
    }
    const gathered = new Map<string, Verdict[]>();
    for (const one of verdicts) {
      const goal = targetOf(one.target)?.goal ?? 0;
      const key = `${card.id} ${goal === open ? one.target : goal} ${one.direction}`;
      gathered.set(key, [...(gathered.get(key) ?? []), one]);
    }
    return [...gathered].map(([key, of]): Bond => {
      const [first] = of;
      const goal = targetOf(first?.target ?? '')?.goal ?? 0;
      const direction = first?.direction ?? 'named';
      const angle = goal === open ? midOf(angles, first?.target ?? '') : midOfGoal(angles, goal) + SPREAD[direction];
      return {
        key,
        card,
        direction,
        verdicts: of,
        goal,
        path: pathFrom(card, angle),
        width: Math.min(9, 1 + Math.sqrt(of.length) * 1.3),
        proposed: of.every(one => one.proposed),
      };
    });
  });
}

/** A tension as a line between two targets, with where its score stands. */
export function tensionLine(
  angles: Angles,
  tension: DeepReadonly<SdgDocument>['tensions'][number],
): { path: string; at: Point } {
  const [a, b] = [midOf(angles, tension.a), midOf(angles, tension.b)];
  let apart = Math.abs(a - b) % ROUND;
  apart = Math.min(apart, ROUND - apart);
  const middle = Math.atan2(Math.sin(a) + Math.sin(b), Math.cos(a) + Math.cos(b));
  const bend = pointAt(middle, INNER * (0.74 - 0.74 * Math.sin(apart / 2)));
  const [one, other] = [pointAt(a, INNER - 3), pointAt(b, INNER - 3)];
  return {
    path: `M${said(one)}Q${said(bend)} ${said(other)}`,
    at: { x: one.x / 4 + bend.x / 2 + other.x / 4, y: one.y / 4 + bend.y / 2 + other.y / 4 },
  };
}

/* ---- the names outside the ring ------------------------------------------------------------------------------ */

export interface Label {
  readonly target: string;
  readonly at: Point;
  readonly side: 1 | -1;
  readonly line: string;
}
const LINE = 22;
/** The names of targets beside the ring, kept apart from each other and close to their stretch of it. */
export function labelsOf(targets: Iterable<string>, angles: Angles): Label[] {
  const all = [...new Set(targets)].map(target => ({ target, angle: midOf(angles, target) }));
  return ([1, -1] as const).flatMap(side => {
    const own = all
      .filter(one => Math.sin(one.angle) >= 0 === side > 0)
      .map(one => ({ ...one, y: pointAt(one.angle, LABELS).y }))
      .sort((a, b) => a.y - b.y);
    for (let turn = 0; turn < 160; turn++) {
      own.forEach((one, i) => {
        const before = own[i - 1];
        const near = before ? LINE - (one.y - before.y) : 0;
        if (before && near > 0) {
          one.y += near / 2;
          before.y -= near / 2;
        }
      });
      for (const one of own) {
        one.y = Math.min(SIZE.height - 12, Math.max(14, one.y));
      }
    }
    return own.map(({ target, angle, y }): Label => {
      const down = y - MIDDLE.y;
      const x = MIDDLE.x + side * Math.max(34, Math.sqrt(Math.max(0, (LABELS - 4) ** 2 - down ** 2)) + 4);
      return {
        target,
        side,
        at: { x, y },
        line: `M${said(pointAt(angle, OUTER + 2))}L${said({ x: x - side * 4, y })}`,
      };
    });
  });
}

/* how far across the ring a target is filled */
export const FILLED = { fully: 1, partly: 0.55, named: 0.2 } as const;
/** Whether a target is of what the ring brings forward. */
export const isLit = (states: readonly State[], wanted: State | ''): boolean => !wanted || states.includes(wanted);
