/* What identifies a document that is an .adp of its own (project-format.md, section 11): the lines of comment before
   its first key, its id, its name, its kind and, where they were chosen, its icon and the colour of its icon. It is
   the same for every kind that is kept that way, and is read and written here once. Nothing here reads a disk. */
import type { Node } from 'yaml';
import { headerOf, iconColour, quoted, text, word } from './settings';

export interface DocumentIdentity {
  /* the lines of comment before the first key, each with its # */
  header: string[];
  id: string;
  name: string;
  /* its kind as the file names it, with its version */
  kind: string;
  icon?: string;
  /* the colour its icon is drawn in, where that is not the colour of its kind */
  colour?: string;
}
/* the keys that identify a document, in the order they are written */
export const IDENTITY = ['id', 'name', 'kind', 'icon', 'colour'] as const;

/* what identifies a document, from the keys its file holds and the text they were read from */
export function identityOf(keys: Map<string, Node | null>, source: string): DocumentIdentity {
  const identity: DocumentIdentity = {
    header: headerOf(source),
    id: text(keys.get('id'), 'id'),
    name: text(keys.get('name'), 'name'),
    kind: text(keys.get('kind'), 'kind'),
  };
  if (keys.has('icon')) {
    identity.icon = text(keys.get('icon'), 'icon');
  }
  if (keys.has('colour')) {
    identity.colour = iconColour(keys.get('colour'), 'colour');
  }
  return identity;
}
/* the first lines of a document's file: its comment, and what identifies it */
export function identityLines(identity: DocumentIdentity): string[] {
  const lines = [
    ...identity.header,
    `id: ${word(identity.id)}`,
    `name: ${quoted(identity.name)}`,
    `kind: ${word(identity.kind)}`,
  ];
  if (identity.icon) {
    lines.push(`icon: ${word(identity.icon)}`);
  }
  if (identity.colour) {
    lines.push(`colour: ${word(identity.colour)}`);
  }
  return lines;
}
