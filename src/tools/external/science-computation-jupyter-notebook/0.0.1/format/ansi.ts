/* Where the ANSI codes of a terminal are in a text (etalii.adp spec 123, FR-024). The characters that begin and end a
   code are looked for as text, so the expressions here hold no control characters. */

import { nth } from '../../../../../core/platform/present';
export interface AnsiCode {
  readonly from: number;
  readonly to: number;
  /* the numbers of a code that sets how the text after it looks, as they are written: 1;31 */
  readonly look?: string;
}

const ESCAPE = '\u001b';
const BELL = '\u0007';
/* what follows the escape: a code with its numbers, or one of a single character */
const AFTER_ESCAPE = /\[(?:([0-9;]*)m|[0-9;?]*[ -/]*[@-~])|[@-Z\\-_]/y;

/* where a command to the terminal ends (its title, a link), from the ] that opens it; undefined where it does not */
function commandEnd(text: string, open: number): number | undefined {
  let at = open;
  while (at < text.length && text[at] !== BELL && text[at] !== ESCAPE) {
    at++;
  }
  if (text[at] === BELL) {
    return at + 1;
  }
  return text.startsWith(`${ESCAPE}\\`, at) ? at + 2 : undefined;
}

/** The ANSI codes of a text, in their order. */
export function ansiCodesOf(text: string): AnsiCode[] {
  const codes: AnsiCode[] = [];
  let from = text.indexOf(ESCAPE);
  while (from >= 0) {
    let next = from + 1;
    const end = text[next] === ']' ? commandEnd(text, next) : undefined;
    if (end !== undefined) {
      codes.push({ from, to: end });
      next = end;
    } else {
      AFTER_ESCAPE.lastIndex = next;
      const found = AFTER_ESCAPE.exec(text);
      if (found) {
        next += found[0].length;
        codes.push({ from, to: next, look: nth(found, 1) });
      }
    }
    from = text.indexOf(ESCAPE, next);
  }
  return codes;
}

/** A text without its ANSI codes. */
export function withoutAnsi(text: string): string {
  let out = '';
  let at = 0;
  for (const code of ansiCodesOf(text)) {
    out += text.slice(at, code.from);
    at = code.to;
  }
  return out + text.slice(at);
}
