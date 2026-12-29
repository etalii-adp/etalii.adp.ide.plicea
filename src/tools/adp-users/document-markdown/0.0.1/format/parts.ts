/* Where a large Markdown text is cut into parts that are read one at a time, for the page that shows it and the check of
   its file. */
import { nth, present } from '../../../../../core/platform/present';

/* A text larger than this is read in parts of about PART characters, each read once and kept while it is unchanged:
   reading a text takes longer than its length alone says, so that a megabyte read at once takes seconds, and a change
   of one part reads that part again (spec 107, SC-004). A smaller text is read whole. */
const WHOLE = 64 * 1024;

/* A part ends before a line of its own choosing, as its words say (a cut made by what is there, not by counting), so
   that a change in one part leaves where the others start as it was, and they are not read again: at the first such
   line after PART characters, and at the latest after LONGEST. */
const PART = 4 * 1024;

const LONGEST = 32 * 1024;

const chosen = (line: string): boolean => {
  let hash = 2166136261;
  for (let at = 0; at < Math.min(line.length, 64); at++) {
    hash = Math.imul(hash ^ line.charCodeAt(at), 16777619);
  }
  return (hash >>> 0) % 4 === 0;
};

/* Where a text may be cut into parts that read as the whole does: before a line that follows a blank line, starts at
   its first column and is not a list item, outside a front matter, a fenced code block, a comment and a raw HTML
   block. A definition of a link or a footnote holds for the whole text, so each part is read with them after it. */
function cutsOf(text: string): number[] {
  const cuts: number[] = [];
  let fence: string | null = null;
  let raw: RegExp | null = null;
  let blank = false;
  let at = 0;
  let last = 0;
  if (/^---\r?\n/.test(text)) {
    const end = /\n---[ \t]*\r?\n/.exec(text);
    at = end ? end.index + end[0].length : text.length;
  }
  while (at < text.length) {
    const next = text.indexOf('\n', at);
    const line = text.slice(at, next < 0 ? text.length : next).replace(/\r$/, '');
    if (fence) {
      if (line.trimStart().startsWith(fence)) {
        fence = null;
      }
    } else if (raw) {
      if (raw.test(line)) {
        raw = null;
      }
    } else if (!line.trim()) {
      blank = true;
    } else {
      if (
        blank &&
        !/^[ \t]/.test(line) &&
        /* a part that starts with one would read what follows as a front matter */
        line !== '---' &&
        !/^(?:[-*+]|\d{1,9}[.)])(?:[ \t]|$)/.test(line) &&
        ((at - last >= PART && chosen(line)) || at - last >= LONGEST)
      ) {
        cuts.push(at);
        last = at;
      }
      blank = false;
      const opened = /^ {0,3}(`{3,}|~{3,})/.exec(line);
      if (opened) {
        fence = nth(opened, 1);
      } else if (/^ {0,3}<!--/.test(line) && !line.includes('-->')) {
        raw = /-->/;
      } else if (/^ {0,3}<(pre|script|style|textarea)\b/i.test(line)) {
        const tag = present(/^ {0,3}<(\w+)/.exec(line), '/^ {0,3}<(\\w+)/.exec(line)')[1];
        if (!new RegExp(`</${tag}>`, 'i').test(line)) {
          raw = new RegExp(`</${tag}>`, 'i');
        }
      }
    }
    at = next < 0 ? text.length : next + 1;
  }
  return cuts;
}

/* where the parts of a text start, and its end: a text that is not large is one part */
export const placesOf = (text: string): number[] =>
  text.length <= WHOLE ? [0, text.length] : [0, ...cutsOf(text), text.length];
