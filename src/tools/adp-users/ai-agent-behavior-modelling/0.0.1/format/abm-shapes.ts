/* What an agent behavior model is read into, and the words its lines begin with. */
import { type KindId, fromKeyword } from './kinds';
import { nth } from '../../../../../core/platform/present';

export interface AbmNode {
  /* its place in the tree: 1, 1.2, 1.2.1 */
  id: string;
  kind: KindId;
  label: string;
  /* a Retry's number of attempts; 0 for every other kind */
  attempts: number;
  notes: string;
  /* false where the item had no keyword and is read as a Do */
  keyword: boolean;
  /* the keyword as it is written, a Retry's count included */
  keywordText: string;
  /* its line, counted from 0 */
  line: number;
  /* the lines of its notes, where it has any */
  notesFrom: number;
  notesTo: number;
  /* the last line of it, its notes and everything beneath it */
  end: number;
  /* the column its marker stands at, and the column its text starts at */
  indent: number;
  content: number;
  marker: string;
  parent: string | undefined;
  children: string[];
}

export interface Finding {
  code: string;
  severity: 'error' | 'warning' | 'info';
  message: string;
  /* the line it is about, counted from 0, and the node, where it is about one */
  line: number;
  node?: string;
}

export interface Behavior {
  /* the lines of the file without their endings, and with them as they are written */
  lines: string[];
  raw: string[];
  /* the ending new lines are written with: the file's own */
  eol: string;
  nodes: AbmNode[];
  byId: Map<string, AbmNode>;
  roots: AbmNode[];
  /* the line of the Behavior heading, where there is one, and the last line of its section */
  section: number | undefined;
  sectionEnd: number;
  /* the column the roots stand at */
  listIndent: number;
  /* the ids linked nodes share with items of other documents, by their places, and the line that says so */
  links: Map<string, string>;
  linksLine: number;
}

export const HEADING = /^ {0,3}(#{1,6})\s+(?!\s)(.*)/;
/* the #s a heading may be closed with */
export const CLOSING = /(?<!#)#+$/;
/* A line of three or more marks of one kind, optionally separated by spaces, is a thematic break and no item. */
export const ITEM = /^([ \t]*)(?!([-*])(?:[ \t]*\2){2,}[ \t]*$)([-*+])([ \t]+)((?![-*_](\s*[-*_]){2,}\s*$)\S.*)$/;
const BOLD_LEAD = /^\*\*([^*]+?)\*\*(.*)$/;
export const LINKS_LINE = /^<!--\s*links:(.*?)-->\s*$/;

/* the column the first character that is not blank stands at, a tab counting four */
export function columnOf(text: string): number {
  let column = 0;
  for (const character of text) {
    if (character === ' ') {
      column++;
    } else if (character === '\t') {
      column += 4 - (column % 4);
    } else {
      break;
    }
  }
  return column;
}

/* a text without up to so many columns of blanks at its start */
export function outdented(text: string, columns: number): string {
  let column = 0;
  let at = 0;
  while (at < text.length && column < columns && (text[at] === ' ' || text[at] === '\t')) {
    column += text[at] === '\t' ? 4 - (column % 4) : 1;
    at++;
  }
  return text.slice(at);
}

export const isBehavior = (text: string): boolean => /^behaviou?r$/i.test(text.trim());

/* which lines are inside a fenced code block, the fences included: never read as headings or items */
export function fencedLines(lines: readonly string[]): boolean[] {
  const fenced = lines.map(() => false);
  let open: string | null = null;
  lines.forEach((line, at) => {
    const trimmed = line.trimStart();
    if (open === null) {
      if (trimmed.startsWith('```') || trimmed.startsWith('~~~')) {
        open = trimmed.slice(0, 3);
        fenced[at] = true;
      }
      return;
    }
    fenced[at] = true;
    if (trimmed.startsWith(open)) {
      open = null;
    }
  });
  return fenced;
}

/* a node's kind, label and keyword, or a Do labelled with the whole text where it carries no keyword */
export function readText(text: string): {
  kind: KindId;
  attempts: number;
  label: string;
  keywordText: string;
  keyword: boolean;
} {
  const lead = BOLD_LEAD.exec(text);
  if (lead) {
    let keyword = nth(lead, 1).trim();
    let label = nth(lead, 2);
    if (keyword.endsWith(':')) {
      keyword = keyword.slice(0, -1).trimEnd();
    } else if (label.startsWith(':')) {
      label = label.slice(1);
    }
    const known = fromKeyword(keyword);
    if (known) {
      return { kind: known.kind, attempts: known.attempts, label: label.trim(), keywordText: keyword, keyword: true };
    }
  }
  return { kind: 'action', attempts: 0, label: text.trim(), keywordText: '', keyword: false };
}

/* the line of links: each place with the id it shares */
export function readLinks(lines: readonly string[]): { links: Map<string, string>; line: number } {
  const links = new Map<string, string>();
  for (let at = lines.length - 1; at >= 0; at--) {
    const found = LINKS_LINE.exec(nth(lines, at).trim());
    if (!found) {
      continue;
    }
    for (const pair of nth(found, 1).trim().split(/\s+/)) {
      const [place, id] = pair.split('=');
      if (place && id && /^\d+(\.\d+)*$/.test(place)) {
        links.set(place, id);
      }
    }
    return { links, line: at };
  }
  return { links, line: -1 };
}
