/* What the texts and the shapes of a page look like, and how high a text is in the letters it has: what the layouts of
   the formats share. */
import type { Box, Dressed, Placed } from '../format/report';
import { LINE, linesIn } from './text';

export const PLAIN: Dressed = {
  font: '',
  size: 10,
  bold: false,
  italic: false,
  underline: false,
  colour: '#000000',
  align: 'left',
  valign: 'top',
  pad: { left: 0, right: 0, top: 0, bottom: 0 },
  lines: {},
};
/** A text in a box: its lines, and how high the box is that holds them all. */
export function textIn(text: string, width: number, look: Dressed): { lines: string[]; height: number } {
  const lines = text
    ? linesIn(text, Math.max(4, width - look.pad.left - look.pad.right + 0.5), look.size, look.bold)
    : [];
  return { lines, height: lines.length * look.size * LINE + look.pad.top + look.pad.bottom };
}
/** A text placed on a page, in a box that grows with it where that is asked. */
export function placedText(key: string, text: string, box: Box, look: Dressed, grows: boolean): Placed {
  const { lines, height } = textIn(text, box.width, look);
  const high = grows ? Math.max(box.height, height) : box.height;
  /* what does not fit in a box that stays as it is, is not shown */
  const fits = grows
    ? lines
    : lines.slice(0, Math.max(1, Math.floor((high - look.pad.top - look.pad.bottom + 1.5) / (look.size * LINE))));
  return { key, kind: 'text', box: { ...box, height: high }, look, lines: fits };
}
/** What is placed, moved by so much. */
export const shifted = (one: Placed, x: number, y: number): Placed => ({
  ...one,
  box: { ...one.box, x: one.box.x + x, y: one.box.y + y },
});
/* a colour by the names both formats know, else as CSS reads it; undefined for one that shows nothing */
const COLOUR = /^(?:#(?:[0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})|[a-z]+)$/i;
/** A colour of a report as a page draws it: undefined where it is none or shows nothing. */
export function colourOf(said: string | undefined): string | undefined {
  const text = said?.trim() ?? '';
  if (!COLOUR.test(text) || /^(?:transparent|none|notset)$/i.test(text)) {
    return undefined;
  }
  /* RDL writes how much shows through first, CSS last */
  return text.length === 9 ? `#${text.slice(3)}${text.slice(1, 3)}` : text;
}
/** Whether a text can be read as a colour. */
export const isColour = (said: string): boolean => COLOUR.test(said.trim());
