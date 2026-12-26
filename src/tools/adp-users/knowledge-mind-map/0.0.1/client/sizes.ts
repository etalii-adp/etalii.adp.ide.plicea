/* How large a node of a mind map is drawn, by its text mode (document.ts): compact on one line, never wider than a
   compact node is, and cut short where its text is longer; expanded on one line as wide as its text; and multiline
   wrapped to the width of a compact node, as many lines high as that takes. The text is measured in the page where
   there is one, by an element nobody sees that is written as a node's text is; without a page (the tests) it is counted
   by its letters. */
import { perhaps } from '../../../../../core/platform/present';
import type { TextMode } from '../document';

/* how high a node of one line is, the central topic's, and how wide a compact node is at most */
export const LINE = { height: 28, root: 36, widest: 260 } as const;
/* what a node has around its text: its padding and border, and the button of a link beside it */
const AROUND = { node: 28, root: 36, link: 26 } as const;
/* how high a line of text is in a node of several, and what is above and under them */
const LINE_HEIGHT = { node: 17, root: 19 } as const;
const PADDING = 10;

let ruler: HTMLElement | null = null;
const MEASURED = new Map<string, readonly [number, number]>();
const MOST_MEASURED = 4000;

/* how wide and how high a text is written in a node, wrapped within a width where one is given */
function measured(text: string, root: boolean, wrap?: number): readonly [number, number] {
  const key = `${root ? 'r' : 'n'}\u0000${wrap ?? ''}\u0000${text}`;
  const was = MEASURED.get(key);
  if (was) {
    return was;
  }
  let size: readonly [number, number];
  if (typeof document === 'undefined' || !perhaps(document.body)) {
    /* counted: a letter as wide as a letter is on average, and the lines wrapped by that */
    const each = root ? 8 : 7.3;
    const lines = text.split('\n');
    const widest = Math.max(...lines.map(line => line.length * each));
    const rows = wrap
      ? lines.reduce((sum, line) => sum + Math.max(1, Math.ceil((line.length * each) / wrap)), 0)
      : lines.length;
    size = [wrap ? Math.min(wrap, widest) : widest, rows * (root ? LINE_HEIGHT.root : LINE_HEIGHT.node)];
  } else {
    if (!ruler?.isConnected) {
      ruler = document.createElement('div');
      ruler.className = 'km-mind-measure';
      ruler.setAttribute('aria-hidden', 'true');
      document.body.append(ruler);
    }
    ruler.classList.toggle('root', root);
    ruler.classList.toggle('wraps', wrap !== undefined);
    ruler.style.width = wrap === undefined ? '' : `${wrap}px`;
    /* a text that ends in a line break is as high as one more line: what is typed after it shows there */
    ruler.textContent = text.endsWith('\n') ? `${text} ` : text || ' ';
    const box = ruler.getBoundingClientRect();
    size = [Math.ceil(box.width), Math.ceil(box.height)];
  }
  if (MEASURED.size > MOST_MEASURED) {
    MEASURED.clear();
  }
  MEASURED.set(key, size);
  return size;
}

/* how wide and how high a node is drawn, by what it says, whether it has a link, how wide an icon after its text is
   (none: 0), and its mode */
export function sizeOf(
  text: string,
  mode: TextMode,
  { root = false, link = false, icon = 0 }: { root?: boolean; link?: boolean; icon?: number } = {},
): { width: number; height: number } {
  const around = (root ? AROUND.root : AROUND.node) + (link ? AROUND.link : 0) + icon;
  const line = root ? LINE.root : LINE.height;
  const least = around + 12;
  if (mode === 'multiline') {
    const [width, height] = measured(text, root, LINE.widest - around);
    return {
      width: Math.max(least, Math.min(LINE.widest, width + around)),
      height: Math.max(line, height + PADDING),
    };
  }
  /* on one line: line breaks it was typed with show as spaces */
  const [width] = measured(text.replace(/(?<!\s)\s*\n\s*/g, ' '), root);
  return {
    width: Math.max(least, mode === 'expanded' ? width + around : Math.min(LINE.widest, width + around)),
    height: line,
  };
}
