/* The difference between two texts, line by line: what a person is shown when a file changed on disk while they were
   editing it. The lines that are the same are found by the shortest way from the one text to the other (lines.ts); a line of the first text
   alone is marked -, a line of the second alone +, and of the lines that are the same only a few around a change are
   shown. Nothing here knows a page. */
import { stepsWithin } from './lines';
import { changedWithin, type Piece } from './words';
import { nth } from '../../platform/present';

export interface DifferenceLine {
  /* a line both texts have, a line of the first alone, a line of the second alone, or lines that are left out */
  mark: ' ' | '-' | '+' | '…';
  text: string;
  /* where only some of a line of one text alone changed, its pieces */
  pieces?: readonly Piece[];
}

/* the lines with what changed within each run of lines of one text alone, word by word */
function withWords(lines: readonly DifferenceLine[]): DifferenceLine[] {
  const out = [...lines];
  for (let at = 0; at < out.length;) {
    if (nth(out, at).mark === ' ') {
      at++;
      continue;
    }
    let end = at;
    while (end < out.length && nth(out, end).mark !== ' ') {
      end++;
    }
    const run = out.slice(at, end);
    const [gone, come] = [run.filter(line => line.mark === '-'), run.filter(line => line.mark === '+')];
    const within = changedWithin(
      gone.map(line => line.text),
      come.map(line => line.text),
    );
    let [g, c] = [0, 0];
    for (let line = at; line < end; line++) {
      const pieces = nth(out, line).mark === '-' ? within.gone[g++] : within.come[c++];
      if (pieces) {
        out[line] = { ...nth(out, line), pieces };
      }
    }
    at = end;
  }
  return out;
}

/* how many lines that are the same show before and after a change */
const AROUND = 3;
/* how many lines two texts may differ by and still be compared line by line */
const FARTHEST = 2000;

/* every line of both texts, in the order of the texts, with what it is; where they differ too much to compare,
   everything between the ends that are the same is shown as it is in each */
export function compared(first: readonly string[], second: readonly string[]): DifferenceLine[] {
  const found = stepsWithin(first, second, FARTHEST);
  if (found) {
    return found.map(step => ({ mark: step.kind, text: step.line }));
  }
  let start = 0;
  while (start < first.length && start < second.length && first[start] === second[start]) {
    start++;
  }
  let [endFirst, endSecond] = [first.length, second.length];
  while (endFirst > start && endSecond > start && first[endFirst - 1] === second[endSecond - 1]) {
    endFirst--;
    endSecond--;
  }
  const same = (text: string): DifferenceLine => ({ mark: ' ', text });
  return [
    ...first.slice(0, start).map(same),
    ...first.slice(start, endFirst).map((text): DifferenceLine => ({ mark: '-', text })),
    ...second.slice(start, endSecond).map((text): DifferenceLine => ({ mark: '+', text })),
    ...first.slice(endFirst).map(same),
  ];
}

/* The difference between two texts as lines to show: every line that is in one of them alone, with a few lines around
   it, and one line in the place of the lines that are left out. Nothing where the texts are the same. */
export function difference(first: string, second: string): DifferenceLine[] {
  const lines = withWords(compared(first.split('\n'), second.split('\n')));
  const shown = lines.map(() => false);
  lines.forEach((line, at) => {
    if (line.mark === ' ') {
      return;
    }
    for (let near = Math.max(0, at - AROUND); near <= Math.min(lines.length - 1, at + AROUND); near++) {
      shown[near] = true;
    }
  });
  const out: DifferenceLine[] = [];
  lines.forEach((line, at) => {
    if (shown[at]) {
      out.push(line);
    } else if (shown.includes(true) && out.at(-1)?.mark !== '…') {
      out.push({ mark: '…', text: '' });
    }
  });
  return out;
}
