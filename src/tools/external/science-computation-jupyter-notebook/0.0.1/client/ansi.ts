/* The colours of a terminal in the text of an output (etalii.adp spec 123, FR-024): a text with ANSI codes as pieces,
   each with the colours and weight its codes set (the 16 colours as classes of the page's palette, the 256 and the
   true colours as they are), and every other code left out. Nothing here draws. */
import { present } from '../../../../../core/platform/present';

export interface Piece {
  readonly text: string;
  readonly fg?: string;
  readonly bg?: string;
  readonly bold?: boolean;
  readonly faint?: boolean;
  readonly italic?: boolean;
  readonly underline?: boolean;
}

const NAMES = ['black', 'red', 'green', 'yellow', 'blue', 'magenta', 'cyan', 'white'];

/* one of the 256 colours: the 16 by their names, the cube and the greys as they are */
function colour256(n: number): string {
  if (n < 8) {
    return present(NAMES[n], 'NAMES[n]');
  }
  if (n < 16) {
    return `bright-${NAMES[n - 8]}`;
  }
  if (n < 232) {
    const v = n - 16;
    const step = (x: number): number => (x ? 55 + x * 40 : 0);
    return `rgb(${step(Math.floor(v / 36))},${step(Math.floor(v / 6) % 6)},${step(v % 6)})`;
  }
  const grey = 8 + (n - 232) * 10;
  return `rgb(${grey},${grey},${grey})`;
}

// eslint-disable-next-line no-control-regex
const CODE =
  /\u001b\[([0-9;]*)m|\u001b\[[0-9;?]*[ -/]*[@-~]|\u001b\][^\u0007\u001b]*(?:\u0007|\u001b\\)|\u001b[@-Z\\-_]/g;

/** A text with ANSI codes, as pieces of one look each. */
export function piecesOf(text: string): Piece[] {
  const pieces: Piece[] = [];
  let look: Omit<Piece, 'text'> = {};
  let at = 0;
  const push = (until: number): void => {
    if (until > at) {
      pieces.push({ text: text.slice(at, until), ...look });
    }
  };
  for (const match of text.matchAll(CODE)) {
    push(match.index);
    at = match.index + match[0].length;
    if (match[1] === undefined) {
      continue;
    }
    const codes = match[1] === '' ? [0] : match[1].split(';').map(Number);
    let next: Record<string, unknown> = { ...look };
    for (let i = 0; i < codes.length; i++) {
      const code = present(codes[i], 'codes[i]');
      if (code === 0) {
        next = {};
      } else if (code === 1) {
        next.bold = true;
      } else if (code === 2) {
        next.faint = true;
      } else if (code === 3) {
        next.italic = true;
      } else if (code === 4) {
        next.underline = true;
      } else if (code === 22) {
        delete next.bold;
        delete next.faint;
      } else if (code === 23) {
        delete next.italic;
      } else if (code === 24) {
        delete next.underline;
      } else if (code >= 30 && code <= 37) {
        next.fg = NAMES[code - 30];
      } else if (code === 39) {
        delete next.fg;
      } else if (code >= 40 && code <= 47) {
        next.bg = NAMES[code - 40];
      } else if (code === 49) {
        delete next.bg;
      } else if (code >= 90 && code <= 97) {
        next.fg = `bright-${NAMES[code - 90]}`;
      } else if (code >= 100 && code <= 107) {
        next.bg = `bright-${NAMES[code - 100]}`;
      } else if ((code === 38 || code === 48) && codes[i + 1] === 5) {
        next[code === 38 ? 'fg' : 'bg'] = colour256(codes[i + 2] ?? 0);
        i += 2;
      } else if ((code === 38 || code === 48) && codes[i + 1] === 2) {
        next[code === 38 ? 'fg' : 'bg'] = `rgb(${codes[i + 2] ?? 0},${codes[i + 3] ?? 0},${codes[i + 4] ?? 0})`;
        i += 4;
      }
    }
    look = next as Omit<Piece, 'text'>;
  }
  push(text.length);
  return pieces;
}
