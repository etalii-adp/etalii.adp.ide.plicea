/* How wide and how high a text of a report is, worked out rather than measured, so that a page is laid out alike on the
   page, by the agent and in a test: the letters of a report are near enough those of Helvetica. */

/* the widths of the letters from the space on, in thousandths of the size of the letters */
const WIDTHS = [
  278, 278, 355, 556, 556, 889, 667, 191, 333, 333, 389, 584, 278, 333, 278, 278, 556, 556, 556, 556, 556, 556, 556,
  556, 556, 556, 278, 278, 584, 584, 584, 556, 1015, 667, 667, 722, 722, 667, 611, 778, 722, 278, 500, 667, 556, 833,
  722, 778, 667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 278, 278, 278, 469, 556, 333, 556, 556, 500, 556,
  556, 278, 556, 556, 222, 222, 500, 222, 833, 556, 556, 556, 556, 333, 500, 278, 556, 500, 722, 500, 500, 500, 334,
  260, 334, 584,
];
/** How wide a line of text is, in letters of a size. */
export function textWidth(text: string, size: number, bold = false): number {
  let width = 0;
  for (const letter of text) {
    width += WIDTHS[(letter.codePointAt(0) ?? 32) - 32] ?? 600;
  }
  return (width * size * (bold ? 1.06 : 1)) / 1000;
}
/** The lines a text takes in a width: broken at its spaces, and in a word that is wider than all of it. */
export function linesIn(text: string, width: number, size: number, bold = false): string[] {
  return text.split(/\r?\n/).flatMap(paragraph => {
    const lines: string[] = [];
    let line = '';
    for (const word of paragraph.split(' ')) {
      const next = line ? `${line} ${word}` : word;
      if (textWidth(next, size, bold) <= width || !next) {
        line = next;
        continue;
      }
      if (line) {
        lines.push(line);
      }
      line = word;
      while (textWidth(line, size, bold) > width && line.length > 1) {
        let fits = line.length - 1;
        while (fits > 1 && textWidth(line.slice(0, fits), size, bold) > width) {
          fits--;
        }
        lines.push(line.slice(0, fits));
        line = line.slice(fits);
      }
    }
    return [...lines, line];
  });
}
/** A text cut off with a sign that more follows, where it is wider than its room. */
export function shortened(text: string, width: number, size: number, bold = false): string {
  if (textWidth(text, size, bold) <= width) {
    return text;
  }
  let kept = text;
  while (kept.length > 1 && textWidth(`${kept}…`, size, bold) > width) {
    kept = kept.slice(0, -1);
  }
  return `${kept.trimEnd()}…`;
}
/* how far apart the lines of a text are, by the size of its letters */
export const LINE = 1.2;
