/* Which moment of a calendar is under a point of the page. A day that is drawn says which it is (data-day), and one that
   is drawn by its hours says so too (data-hours); a place above the hours, where entire days are, is data-strip. */
import type { Point } from '../../../../../../core/client/portal/tool/kit';
import { DAY } from '../../disk/days';

export interface Place {
  readonly day: number;
  /* the minute of the day, where the day is drawn by its hours */
  readonly minute?: number;
  readonly strip: boolean;
}
/** The day, and the minute of it, under a point of the page. */
export function placeAt({ x, y }: Point, within?: Element | null): Place | undefined {
  const on = document
    .elementsFromPoint(x, y)
    .find(
      (one): one is HTMLElement =>
        one instanceof HTMLElement && one.dataset.day !== undefined && (!within || within.contains(one)),
    );
  if (!on) {
    return undefined;
  }
  const day = Number(on.dataset.day);
  if (on.dataset.hours === undefined) {
    return { day, strip: on.dataset.strip !== undefined };
  }
  const box = on.getBoundingClientRect();
  return { day, strip: false, minute: Math.min(DAY - 1, Math.max(0, ((y - box.top) / box.height) * DAY)) };
}
/* what is dragged goes by the quarter of an hour */
export const STEP = 15;
export const stepAt = (minute: number): number => Math.round(minute / STEP) * STEP;
