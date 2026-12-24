/* How much of one text another holds, as git measures it to find a file that was renamed or moved: the lines of the
   first that the second has too, counted by their length, against the larger of the two. A line is the same whether
   it ends in \n or in \r\n, so a file that only had its line endings turned is the same file. Nothing here knows git
   or a page. */

/* how similar two files must be at least for the one to be the other under another name: git's own default */
export const SIMILAR_ENOUGH = 0.5;

/* the lines of a text, each with how many times it is there, and how long the text is counted that way */
export interface Lines {
  counts: Map<string, number>;
  size: number;
}
/* The lines of a text with how often each occurs, as the similarity of two texts is measured. */
export function linesOf(text: string): Lines {
  const counts = new Map<string, number>();
  let size = 0;
  const lines = text.split('\n');
  /* a text that ends its last line has no line after it */
  if (lines.at(-1) === '') {
    lines.pop();
  }
  for (const line of lines) {
    const same = line.endsWith('\r') ? line.slice(0, -1) : line;
    counts.set(same, (counts.get(same) ?? 0) + 1);
    size += same.length + 1;
  }
  return { counts, size };
}

/* From 0, nothing in common, to 1, the same: how many of the second's lines the first has, by their length, against
   the larger of the two. Two texts that differ in size by more than half are not compared line by line. */
export function similarity(first: Lines, second: Lines): number {
  const largest = Math.max(first.size, second.size);
  if (!largest) {
    return 1;
  }
  if (Math.min(first.size, second.size) / largest < SIMILAR_ENOUGH) {
    return 0;
  }
  let common = 0;
  for (const [line, count] of second.counts) {
    const there = first.counts.get(line) ?? 0;
    if (there) {
      common += Math.min(there, count) * (line.length + 1);
    }
  }
  return common / largest;
}
