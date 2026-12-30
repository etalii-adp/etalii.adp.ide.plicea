/* What the Mapping keeps while it shows: which rows are in sight, and bringing the row of what is sought into it. */
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import type { RefObject } from 'preact';
import { type Column, type MappingRow, ROW, asksFor, columnsOf, elementOfRow, openedTo, rowsOf } from './mapping';
import type { Direction } from '../../document';
import { partOf } from '../../format/operations';
import type { SdgState } from '../use-sdg';

/* how many rows beyond the sight are drawn, above and below it */
const BEYOND = 8;
/* how high the column heads and the row of the whole document are, which stay at the top */
export const HEAD = 236;

export interface MappingState {
  readonly rows: readonly MappingRow[];
  readonly columns: readonly Column[];
  readonly from: number;
  readonly to: number;
  readonly narrow: boolean;
  readonly asked: ReturnType<typeof asksFor>;
  readonly scroller: RefObject<HTMLDivElement | null>;
  readonly scrolled: () => void;
  /* selects the row above or below the one that is selected; whether there was one */
  readonly step: (by: number) => boolean;
}

/** What the Mapping keeps while it shows: its rows and columns, which of them are in sight, and going from row to row. */
export function useMapping(state: SdgState): MappingState {
  const { sections, at, look, words, reading, selecting, sought } = state;
  const scroller = useRef<HTMLDivElement>(null);
  const [sight, setSight] = useState({ top: 0, height: 800 });
  const narrow = !!words.trim() || !!look.filter;
  const asked = asksFor(words, look, at, sections, !!reading.source);
  const rows = useMemo(
    () => rowsOf(sections, look, asked, narrow),
    [sections, at, look.folds, look.filter, words, !!reading.source],
  );
  const columns = useMemo(() => columnsOf(look.goal), [look.goal]);
  const scrolled = (): void => {
    const element = scroller.current;
    if (element && (element.scrollTop !== sight.top || element.clientHeight !== sight.height)) {
      setSight({ top: element.scrollTop, height: element.clientHeight });
    }
  };
  useLayoutEffect(() => {
    const element = scroller.current;
    if (!element) {
      return;
    }
    const watching = new ResizeObserver(scrolled);
    watching.observe(element);
    return () => {
      watching.disconnect();
    };
  });
  const bring = (row: number): void => {
    const element = scroller.current;
    if (!element || row < 0) {
      return;
    }
    const [top, room] = [row * ROW, element.clientHeight - HEAD];
    if (top < element.scrollTop || top + ROW > element.scrollTop + room) {
      element.scrollTop = Math.max(0, top - room / 2);
    }
  };
  /* the passage of what is sought, and the goal of its target open where it is a target or a verdict */
  const passageOf = (element: string): string | undefined => {
    const part = partOf(element);
    return part?.what === 'v'
      ? state.doc?.verdicts.find(one => one.id === part.id)?.passage
      : part?.what === 'p'
        ? part.id
        : undefined;
  };
  /* a row is brought into sight once for each time it is sought: what a person searches or folds afterwards stays */
  const brought = useRef(0);
  useEffect(() => {
    const passage = sought && sought.times !== brought.current && passageOf(sought.element);
    if (!passage) {
      return;
    }
    if (!rows.some(row => 'passage' in row && row.passage.id === passage)) {
      state.find('');
      state.setLook({ filter: '', folds: { ...look.folds, ...openedTo(passage, sections) } });
      return;
    }
    brought.current = sought.times;
    bring(rows.findIndex(row => 'passage' in row && row.passage.id === passage));
  }, [sought?.times, look.folds]);
  const from = Math.max(0, Math.floor(sight.top / ROW) - BEYOND);
  return {
    rows,
    columns,
    from,
    to: Math.min(rows.length, from + Math.ceil(sight.height / ROW) + 2 * BEYOND),
    narrow,
    asked,
    scroller,
    scrolled,
    step: by => {
      const [picked = ''] = selecting.ids;
      const passage = passageOf(picked);
      const now = rows.findIndex(row => elementOfRow(row) === (passage ? `p:${passage}` : picked));
      const next = rows[Math.max(0, Math.min(rows.length - 1, now < 0 ? 0 : now + by))];
      if (!next) {
        return false;
      }
      selecting.band([elementOfRow(next)], false);
      bring(rows.indexOf(next));
      return true;
    },
  };
}

/** What the bar of several chosen passages keeps: what is said of all of them, and of which target. */
export function useBulk(): {
  direction: Direction;
  setDirection: (to: Direction) => void;
  number: string;
  setNumber: (to: string) => void;
} {
  const [direction, setDirection] = useState<Direction>('for');
  const [number, setNumber] = useState('');
  return { direction, setDirection, number, setNumber };
}
