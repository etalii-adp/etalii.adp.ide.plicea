/* What a week and a day show first of their hours. */
import type { RefObject } from 'preact';
import { useLayoutEffect, useRef } from 'preact/hooks';
import { DAY } from '../../disk/days';
import type { Drawing } from '../drawing';
import { isLong } from '../layout';
import { HOUR } from './measures';

/** Scrolls the hours to the morning, or to the first entry where that is earlier, each time other days show. */
export function useMorning({ state: { found, from, to, look } }: Drawing): RefObject<HTMLDivElement | null> {
  const room = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const starts = found
      .filter(one => !isLong(one) && one.day >= from && one.day < to)
      .map(one => one.start - one.day * DAY - 30);
    room.current?.scrollTo({ top: (Math.max(0, Math.min(7 * 60 + 30, ...starts)) / 60) * HOUR });
  }, [look.view, from]);
  return room;
}
