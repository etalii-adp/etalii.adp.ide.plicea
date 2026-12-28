/* What the graphs of the Analysis view work out: the room they have, what is said of the mark under the pointer or with
   the focus, the shades of a heat map, the parts of a pie and the points of a line (graph.tsx draws them). */
import type { RefObject, VNode } from 'preact';
import { type Dispatch, type StateUpdater, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import { blocksIn, type Block, type Branch, type Leaf } from './layout';

/** The room an element has, followed as it changes. */
export function useRoom<E extends Element>(): {
  readonly at: RefObject<E | null>;
  readonly width: number;
  readonly height: number;
} {
  const at = useRef<E>(null);
  const [room, setRoom] = useState({ width: 0, height: 0 });
  useLayoutEffect(() => {
    const element = at.current;
    if (!element) {
      return;
    }
    const measure = (): void => {
      const width = element.clientWidth;
      const height = element.clientHeight;
      setRoom(was => (was.width === width && was.height === height ? was : { width, height }));
    };
    measure();
    const watch = new ResizeObserver(measure);
    watch.observe(element);
    return () => {
      watch.disconnect();
    };
  }, []);
  return { at, ...room };
}

/** What is said of a mark: its name, and what it has, each with its label. */
export interface Said {
  readonly title: string;
  readonly rows: ReadonlyArray<readonly [value: string, label: string]>;
}
export interface TipAt extends Said {
  readonly left?: string;
  readonly right?: string;
  readonly top?: string;
  readonly bottom?: string;
}
/** The tip beside a mark, on the side of it with the most room. */
export function tipBeside(mark: Element, within: Element, said: Said): TipAt {
  const box = mark.getBoundingClientRect();
  const all = within.getBoundingClientRect();
  const x = box.left - all.left + Math.min(box.width, 40) / 2;
  const isRight = x > all.width / 2;
  const isLow = box.top - all.top > all.height / 2;
  return {
    ...said,
    ...(isRight ? { right: `${all.width - x}px` } : { left: `${x}px` }),
    ...(isLow
      ? { bottom: `${all.bottom - box.top + 4}px` }
      : { top: `${Math.min(box.bottom, box.top + 60) - all.top + 4}px` }),
  };
}

/** How hot a value is, of 0 to 1: a value that is there is never as cool as none. */
export const heatOf = (value: number, most: number): number =>
  value <= 0 || most <= 0 ? 0 : Math.max(0.12, Math.min(1, value / most));
/* the hottest shade: mixed with the background so far that the names on it are readable in both themes */
const HOTTEST = 62;
export const heatColour = (heat: number): string =>
  heat ? `color-mix(in srgb, var(--red) ${Math.round(heat * HOTTEST)}%, var(--editor))` : 'var(--bg)';

/** The blocks of a heat map and how it is walked with the keys: one block takes the focus, the arrows go to the next
    or the one before it. */
function useBlocks<L extends Leaf>(
  tree: Branch<L>,
): {
  readonly at: RefObject<HTMLDivElement | null>;
  readonly blocks: ReadonlyArray<Block<L>>;
  readonly keyed: (event: KeyboardEvent) => void;
} {
  const { at, width, height } = useRoom<HTMLDivElement>();
  const blocks = useMemo(() => blocksIn(tree, { x: 0, y: 0, width, height }), [tree, width, height]);
  return {
    at,
    blocks,
    keyed: event => {
      const steps: Record<string, number> = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 };
      const step = steps[event.key];
      if (!step || !at.current) {
        return;
      }
      event.preventDefault();
      const all = [...at.current.querySelectorAll<HTMLElement>('button')];
      const from = all.indexOf(document.activeElement as HTMLElement);
      const next = all[from + step];
      if (next) {
        for (const one of all) {
          one.tabIndex = one === next ? 0 : -1;
        }
        next.focus();
      }
    },
  };
}

/** A part of a pie. */
export interface Part {
  readonly key: string;
  readonly label: string;
  readonly value: number;
  readonly colour: string;
  readonly icon?: string;
}
/** The parts of a pie as arcs of a ring of circumference 100: how long each is, and where it starts. */
export function arcsOf(parts: readonly Part[]): Array<Part & { readonly long: number; readonly from: number }> {
  const total = parts.reduce((sum, one) => sum + one.value, 0);
  let from = 0;
  return parts
    .filter(one => one.value > 0)
    .map(one => {
      const long = (100 * one.value) / total;
      const arc = { ...one, long, from };
      from += long;
      return arc;
    });
}

/** A line through values in a room, and where each of its points is. */
export interface Drawn {
  readonly line: string;
  readonly points: ReadonlyArray<{ readonly x: number; readonly y: number; readonly index: number }>;
  readonly most: number;
}
/* the round number at or above a value, for the top of an axis */
export function roundUp(value: number): number {
  if (value <= 0) {
    return 1;
  }
  const ten = 10 ** Math.floor(Math.log10(value));
  return (value <= ten ? 1 : value <= 2 * ten ? 2 : value <= 5 * ten ? 5 : 10) * ten;
}
const EDGE = 6;
/** A line through the values in a room of a size, straight past one that is missing; top is the highest value the room
    holds, by default the first round number above them all. */
export function lineOf(
  values: ReadonlyArray<number | undefined>,
  room: { readonly width: number; readonly height: number },
  top?: number,
): Drawn {
  const most = top ?? roundUp(Math.max(0, ...values.map(one => one ?? 0)));
  const step = values.length > 1 ? (room.width - 2 * EDGE) / (values.length - 1) : 0;
  const points = values.flatMap((value, index) =>
    value === undefined
      ? []
      : [{ x: EDGE + index * step, y: EDGE + (1 - value / most) * (room.height - 2 * EDGE), index }],
  );
  return { line: points.map((one, at) => `${at ? 'L' : 'M'}${one.x} ${one.y}`).join(''), points, most };
}

/** Whether something shows at all: it is scrolled into view when it becomes the one chosen. */
export function useSeen(on: boolean): RefObject<HTMLDivElement | null> {
  const at = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (on) {
      at.current?.scrollIntoView({ block: 'nearest' });
    }
  }, [on]);
  return at;
}

type Told = Dispatch<StateUpdater<TipAt | null>>;

/** The blocks of a heat map as they were drawn, until the blocks or what their look goes by change, and what is said of
    the one under the pointer or with the focus. */
export function useHeatMap<L extends Leaf>(
  tree: Branch<L>,
  looks: readonly unknown[],
  draw: (blocks: ReadonlyArray<Block<L>>, at: RefObject<HTMLDivElement | null>, setTip: Told) => VNode[],
): {
  readonly at: RefObject<HTMLDivElement | null>;
  readonly tip: TipAt | null;
  readonly setTip: Told;
  readonly keyed: (event: KeyboardEvent) => void;
  readonly drawn: VNode[];
} {
  const { at, blocks, keyed } = useBlocks(tree);
  const [tip, setTip] = useState<TipAt | null>(null);
  return { at, tip, setTip, keyed, drawn: useMemo(() => draw(blocks, at, setTip), [blocks, ...looks]) };
}

/** The part of a graph that is under the pointer. */
export const useHot = <T>(none: T): [T, Dispatch<StateUpdater<T>>] => useState<T>(none);
