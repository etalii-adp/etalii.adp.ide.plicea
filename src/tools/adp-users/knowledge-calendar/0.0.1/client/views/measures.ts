/* The sizes a calendar is drawn in, which view.css draws the same. */

/* the height of the number of a day in a month, and of a line of its row */
export const HEAD = 26;
export const LINE = 21;
/* the height of an hour, and the hours that are named beside it */
export const HOUR = 46;
export const HOURS = Array.from({ length: 23 }, (_, at) => at + 1);
/* how many marks fit under a day of a year */
export const MARKS = 3;
