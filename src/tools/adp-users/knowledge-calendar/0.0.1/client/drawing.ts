/* What every part of the drawing of a calendar takes, and the times and colors it says things in. */
import { DAY, timeText } from '../disk/days';
import type { Entry, Occurrence } from '../format/occurrences';
import type { CalendarGestures } from './handling/gestures';
import type { CalendarShown, CalendarState } from './use-calendar';
import { isColor } from '../format/colors';

export interface Drawing {
  readonly shown: CalendarShown;
  readonly state: CalendarState;
  readonly gestures: CalendarGestures;
}

/* the color of an entry, and that of one that has none */
export const colorOf = ({ colour }: Entry): string => `var(--${isColor(colour) ? (colour ?? '') : 'accent'})`;

const minuteOf = (moment: number): string => timeText(((moment % DAY) + DAY) % DAY);
/** The time an entry has in a day: "09:00 to 10:30"; nothing of entire days. */
export const hoursSaid = ({ start, end, entire }: Occurrence): string =>
  entire ? '' : `${minuteOf(start)} to ${minuteOf(end)}`;
export const startSaid = ({ start, entire }: Occurrence): string => (entire ? '' : minuteOf(start));
