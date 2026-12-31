/* The keys of a file that were spelled another way before, and what holds them read as it is spelled now
   (docs/naming.md). A file of its own that imports nothing, since every reader of a file asks it. */

/* A key as it is spelled now. Files of before 2027 spell the keys of a color the British way (colour, textColour,
   noteColour): such a key is read as the one of now, and is written as that the next time its file is
   (docs/naming.md). Only these keys: a name a person gave is never respelled. */
const FORMER = new Map([
  ['colour', 'color'],
  ['colours', 'colors'],
  ['textColour', 'textColor'],
  ['noteColour', 'noteColor'],
  ['lineColour', 'lineColor'],
  ['nodeColour', 'nodeColor'],
  ['base_colour', 'base_color'],
  ['flow_colour', 'flow_color'],
  ['line_colour', 'line_color'],
  ['text_colour', 'text_color'],
]);
export const keyNow = (key: string): string => FORMER.get(key) ?? key;

/** What a file holds, with every key of it as it is spelled now. */
export function spelledNow(held: unknown): unknown {
  if (Array.isArray(held)) {
    return held.map(spelledNow);
  }
  if (held === null || typeof held !== 'object') {
    return held;
  }
  const now: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(held)) {
    const named = keyNow(key);
    if (!(named !== key && named in held)) {
      now[named] = spelledNow(value);
    }
  }
  return now;
}
