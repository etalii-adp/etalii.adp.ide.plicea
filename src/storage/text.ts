/* Small things done to a text that a page and the storage both do, each written once. */

/* A text as the text of HTML. Only for what is kept or made as HTML and handed to an element as that: the lines of the
   highlighter, a section of a page as the storage keeps it, and the brief of a new project. Everything else is drawn
   by a template, which needs no escaping. */
const entities: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' };
export const escapeHtml = (text: unknown): string => String(text).replace(/[&<>"]/g, character => entities[character]);

/* a count with what is counted, as one or as more */
export const plural = (count: number, one: string, more = one + 's'): string => `${count} ${count === 1 ? one : more}`;
/* a text with a capital on its first letter */
export const capital = (text: string): string => (text ? text[0].toUpperCase() + text.slice(1) : text);

/* a circle as the text an SVG has, which is how an icon keeps its shapes */
export const circle = (x: number, y: number, radius: number): string => `<circle cx="${x}" cy="${y}" r="${radius}"/>`;

/* the colours the badge of a new project gets, by turns */
export const BADGE_COLOURS: readonly string[] = ['teal', 'orange', 'purple', 'green', 'blue', 'red'];
/* two letters for a badge: the first letters of the first two words, or of the one word */
export const initialsOf = (name: string): string => {
  const words = name.split(/[^\p{L}\p{N}]+/u).filter(Boolean);
  return ((words.length > 1 ? words[0][0] + words[1][0] : words[0]?.slice(0, 2)) ?? 'P').toUpperCase();
};
