/* Where a text that is about to show is shown at (etalii.adp spec 117, FR-013): Problems open the file of what a tool's
   check found as text at its line and column. The place is kept by the id of the item whose text shows, and taken once
   the text has been drawn (tools/code.ts). */
export interface TextPlace {
  readonly line: number;
  readonly column?: number | undefined;
}

const waiting = new Map<string, TextPlace>();

/* the text of an item is shown at a place the next time it is drawn */
export const showTextAt = (itemId: string, at: TextPlace): void => void waiting.set(itemId, at);

/* the place the text of an item is to be shown at, once: nothing where none waits */
export function textPlaceOf(itemId: string): TextPlace | undefined {
  const at = waiting.get(itemId);
  waiting.delete(itemId);
  return at;
}

/* where a line and column are in a text, as an offset into it: the end of the text where it has fewer lines */
export function offsetOf(text: string, at: TextPlace): number {
  let offset = 0;
  for (let line = 1; line < at.line; line++) {
    const next = text.indexOf('\n', offset);
    if (next < 0) {
      return text.length;
    }
    offset = next + 1;
  }
  const end = text.indexOf('\n', offset);
  const length = (end < 0 ? text.length : end) - offset;
  return offset + Math.min(Math.max((at.column ?? 1) - 1, 0), length);
}
