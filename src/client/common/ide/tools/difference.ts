/* The difference between two texts, line by line: what a person is shown when a file changed on disk while they were
   editing it. The lines that are the same are found as the longest run both texts share; a line of the first text
   alone is marked -, a line of the second alone +, and of the lines that are the same only a few around a change are
   shown. Nothing here knows a page. */

export interface DifferenceLine {
  /* a line both texts have, a line of the first alone, a line of the second alone, or lines that are left out */
  mark: ' ' | '-' | '+' | '…';
  text: string;
}

/* how many lines that are the same show before and after a change */
const AROUND = 3;
/* the most lines of the one text times lines of the other that are compared line by line */
const MOST = 4_000_000;

/* every line of both texts, in the order of the texts, with what it is */
export function compared(first: readonly string[], second: readonly string[]): DifferenceLine[] {
  let start = 0;
  while (start < first.length && start < second.length && first[start] === second[start]) start++;
  let [endFirst, endSecond] = [first.length, second.length];
  while (endFirst > start && endSecond > start && first[endFirst - 1] === second[endSecond - 1]) {
    endFirst--;
    endSecond--;
  }
  const same = (line: string): DifferenceLine => ({ mark: ' ', text: line });
  const [a, b] = [first.slice(start, endFirst), second.slice(start, endSecond)];
  const middle: DifferenceLine[] = [];
  if (a.length * b.length > MOST) {
    /* too much to compare: everything between the ends that are the same is shown as it is in each */
    middle.push(...a.map((text): DifferenceLine => ({ mark: '-', text })));
    middle.push(...b.map((text): DifferenceLine => ({ mark: '+', text })));
  } else {
    /* the length of the longest run of lines both have, from each place on */
    const width = b.length + 1;
    const longest = new Uint32Array((a.length + 1) * width);
    for (let i = a.length - 1; i >= 0; i--)
      for (let j = b.length - 1; j >= 0; j--)
        longest[i * width + j] =
          a[i] === b[j]
            ? longest[(i + 1) * width + j + 1] + 1
            : Math.max(longest[(i + 1) * width + j], longest[i * width + j + 1]);
    let [i, j] = [0, 0];
    while (i < a.length || j < b.length)
      if (i < a.length && j < b.length && a[i] === b[j]) {
        middle.push(same(a[i]));
        i++;
        j++;
      } else if (j >= b.length || (i < a.length && longest[(i + 1) * width + j] >= longest[i * width + j + 1]))
        middle.push({ mark: '-', text: a[i++] });
      else middle.push({ mark: '+', text: b[j++] });
  }
  return [...first.slice(0, start).map(same), ...middle, ...first.slice(endFirst).map(same)];
}

/* The difference between two texts as lines to show: every line that is in one of them alone, with a few lines around
   it, and one line in the place of the lines that are left out. Nothing where the texts are the same. */
export function difference(first: string, second: string): DifferenceLine[] {
  const lines = compared(first.split('\n'), second.split('\n'));
  const shown = lines.map(() => false);
  lines.forEach((line, at) => {
    if (line.mark === ' ') return;
    for (let near = Math.max(0, at - AROUND); near <= Math.min(lines.length - 1, at + AROUND); near++)
      shown[near] = true;
  });
  const out: DifferenceLine[] = [];
  lines.forEach((line, at) => {
    if (shown[at]) out.push(line);
    else if (shown.includes(true) && out.at(-1)?.mark !== '…') out.push({ mark: '…', text: '' });
  });
  return out;
}
