/* The entries under an entry, and a link written into the text. */
import { type Body, type Entry, textOf } from './body';
import { readBody } from './read-body';
import { nonEmpty, nth } from '../../../../../core/platform/present';

/* the entries nested directly in an entry, or at the top (null), in the order of the file */
export const childrenOf = (body: Body, parent: Entry | null): Entry[] =>
  body.entries.filter(entry => entry.parent === parent);

/* whether an entry stands in another, at any depth */
export function within(entry: Entry | null, holder: Entry): boolean {
  for (let at = entry; at; at = at.parent) {
    if (at === holder) {
      return true;
    }
  }
  return false;
}

/* The text with an entry known to Plicea's links by an id, or by none where the id is empty: the line of links is
   written under the mark line, and taken away once it names no entry. Entries the file no longer has are dropped. */
export function withLink(text: string, number: string, id: string): string {
  const body = readBody(text);
  const links = new Map(body.links);
  if (id) {
    links.set(number, id);
  } else {
    links.delete(number);
  }
  const numbers = new Set(body.entries.filter(entry => entry.id === entry.number).map(entry => entry.number));
  const pairs = [...links].filter(([one]) => numbers.has(one)).map(([one, its]) => `${one}=${its}`);
  const lines = [...body.lines];
  const line = `<!-- links: ${pairs.join(' ')} -->`;
  if (body.linksAt >= 0) {
    if (pairs.length) {
      lines[body.linksAt] = { ...nth(lines, body.linksAt), text: line };
    } else {
      lines.splice(body.linksAt, 1);
    }
  } else if (pairs.length) {
    const at = body.mark ? body.mark.line + 1 : 1;
    lines.splice(at, 0, { text: line, eol: nonEmpty(lines[0]?.eol) ?? body.eol });
  }
  return textOf(lines);
}
