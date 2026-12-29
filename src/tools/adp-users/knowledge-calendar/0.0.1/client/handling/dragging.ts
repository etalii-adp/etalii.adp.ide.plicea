/* Where an entry comes that is dragged from one place of a calendar to another, by its middle or by its end. */
import { DAY } from '../../disk/days';
import type { Occurrence, Span } from '../../format/occurrences';
import { type Place, STEP, stepAt } from './places';

/** An entry that is dragged by its middle: over days it keeps its time, over hours it goes by the quarter of an hour,
    and between the hours and the entire days above them it becomes the one or the other. */
export function movedTo({ start, end, entire }: Span, from: Place, to: Place): Span {
  const length = end - start;
  if (to.minute === undefined || from.minute === undefined) {
    if (to.minute !== undefined && entire) {
      const at = to.day * DAY + Math.min(DAY - 60, Math.floor(to.minute / 30) * 30);
      return { start: at, end: at + 60, entire: false };
    }
    if (to.strip && from.minute !== undefined) {
      return { start: to.day * DAY, end: (to.day + 1) * DAY, entire: true };
    }
    const by = (to.day - from.day) * DAY;
    return { start: start + by, end: end + by, entire };
  }
  const at = stepAt(start + (to.day - from.day) * DAY + to.minute - from.minute);
  return { start: at, end: at + length, entire };
}
/** An entry that is dragged by its end: it lasts a quarter of an hour, or a day, at least. */
export function endedAt({ start, end, entire }: Span, from: Place, to: Place): Span {
  if (to.minute !== undefined) {
    return { start, end: Math.max(start + STEP, stepAt(to.day * DAY + to.minute)), entire };
  }
  const by = (to.day - from.day) * DAY;
  return { start, end: Math.max(entire ? start + DAY : start + STEP, end + by), entire };
}
/** A new entry that is drawn from one place to another: hours of a day, or entire days. */
export function drawnBetween(from: Place, to: Place): Span {
  if (from.minute !== undefined && to.minute !== undefined) {
    const [a, b] = [from.day * DAY + from.minute, to.day * DAY + to.minute].sort((one, other) => one - other);
    const start = Math.floor((a ?? 0) / STEP) * STEP;
    return { start, end: Math.max(start + STEP, stepAt(b ?? 0)), entire: false };
  }
  return { start: Math.min(from.day, to.day) * DAY, end: (Math.max(from.day, to.day) + 1) * DAY, entire: true };
}
export const sameSpan = (one: Span, other: Span): boolean =>
  one.start === other.start && one.end === other.end && one.entire === other.entire;
export const spanIn = ({ start, end, entire }: Occurrence): Span => ({ start, end, entire });
