/* Small things done to a text that a page and the storage both do, each written once. */
import { nth, present } from '../platform/present';

/* A text as the text of HTML. Only for what is kept or made as HTML and handed to an element as that: the lines of the
   highlighter, a section of a page as the storage keeps it, and the brief of a new project. Everything else is drawn
   by a template, which needs no escaping. */
const entities: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' };
export const escapeHtml = (text: unknown): string =>
  String(text).replace(/[&<>"]/g, character => present(entities[character], 'entities[character]'));

/* A text as the text of Markdown: each character that Markdown would read as more than itself is escaped, so that the
   text shows as it is written, as a name in a new project's brief does. */
export const markdownText = (text: unknown): string =>
  String(text)
    .replace(/[\\`*_[\]|<>~]/g, character => '\\' + character)
    .replace(/^([^\S\r\n\u2028\u2029]*)(\d+)([.)])/gm, '$1$2\\$3')
    .replace(/^([^\S\r\n\u2028\u2029]*)([-+#=])/gm, '$1\\$2');

/* a count with what is counted, as one or as more */
export const plural = (count: number, one: string, more = one + 's'): string => `${count} ${count === 1 ? one : more}`;
/* a text with a capital on its first letter */
export const capital = (text: string): string => (text ? nth(text, 0).toUpperCase() + text.slice(1) : text);

/* a circle as the text an SVG has, which is how an icon keeps its shapes */
export const circle = (x: number, y: number, radius: number): string => `<circle cx="${x}" cy="${y}" r="${radius}"/>`;

/* the colours the badge of a new project gets, by turns */
export const BADGE_COLOURS: readonly string[] = ['teal', 'orange', 'purple', 'green', 'blue', 'red'];
/* two letters for a badge: the first letters of the first two words, or of the one word */
export const initialsOf = (name: string): string => {
  const words = name.split(/[^\p{L}\p{N}]+/u).filter(Boolean);
  return (
    (words.length > 1
      ? present(nth(words, 0)[0], 'words[0][0]') + present(nth(words, 1)[0], 'words[1][0]')
      : words[0]?.slice(0, 2)) ?? 'P'
  ).toUpperCase();
};

/* ---- a moment in a few words, as the pages and the agent word one ---- */
const two = (value: number): string => String(value).padStart(2, '0');
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
/* the days from one moment to another, by the calendar: yesterday evening is one day before this morning */
export function daysBetween(then: Date, now: Date): number {
  const day = (date: Date): number =>
    Math.floor(new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime() / 864e5 + 0.5);
  return day(now) - day(then);
}
/* the time of today and yesterday, the day of this year, and the year before that */
export function whenOf(at: Date, now = new Date()): string {
  const ago = daysBetween(at, now);
  const time = `${two(at.getHours())}:${two(at.getMinutes())}`;
  if (ago === 0) {
    return 'Today ' + time;
  }
  if (ago === 1) {
    return 'Yesterday ' + time;
  }
  return (
    `${at.getDate()} ${MONTHS[at.getMonth()]}` + (at.getFullYear() === now.getFullYear() ? '' : ' ' + at.getFullYear())
  );
}
/* how long ago something was made here: in minutes within the hour, and as whenOf says it after that */
export function agoOf(at: Date, now = new Date()): string {
  const minutes = Math.floor((now.getTime() - at.getTime()) / 60000);
  if (Number.isNaN(minutes)) {
    return '';
  }
  if (minutes < 1) {
    return 'moments ago';
  }
  if (minutes < 60) {
    return minutes === 1 ? 'a minute ago' : `${minutes} minutes ago`;
  }
  return whenOf(at, now);
}
export const inFull = (at: Date): string =>
  `${at.getDate()} ${MONTHS[at.getMonth()]} ${at.getFullYear()}, ${two(at.getHours())}:${two(at.getMinutes())}`;
/* the moment so many days before today at a time of day, as "Today 10:42" and "24 Nov" say one: the time where the
   words hold one, and noon where they do not */
export function momentOf(words: string, days: number, now = new Date()): Date {
  const [, hours, minutes] = /(\d\d):(\d\d)/.exec(words) ?? ['', '12', '00'];
  const at = new Date(now);
  at.setDate(at.getDate() - days);
  at.setHours(Number(hours), Number(minutes), 0, 0);
  return at;
}
