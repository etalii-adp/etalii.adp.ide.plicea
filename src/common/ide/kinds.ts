/* The kinds of item a solution holds, as the catalogue gives them: label, icon, colour, stored form, tool. WORD says
   what each tool is called. */
import { inSentence as sentence } from '../../storage/rules';
import { storage } from './storage';
import type { Item, KindInfo, KindName, ToolName } from './types';

/* a kind by its name; a kind the catalogue does not know shows as a plain file */
export const KINDS = new Proxy({} as Record<KindName, KindInfo>, {
  get: (_kinds, name) => storage.catalogue.kind(String(name)),
});
export const WORD = new Proxy({} as Record<ToolName, string>, {
  get: (_words, tool) => storage.catalogue.words[tool as ToolName] ?? '',
});

/* the kinds a level takes: what it says itself, or what every level takes */
export const acceptsOf = (level: { accepts?: readonly KindName[] }): readonly KindName[] =>
  level.accepts ?? storage.catalogue.defaultAccepts;
/* the colour the icon of an item is drawn in: the one that was chosen for it, or else the one of its kind. A file of
   the File System view is of no kind. */
export const iconColour = (item: Pick<Item, 'kind' | 'colour' | 'pseudo'>): string =>
  item.pseudo ? 'muted' : item.colour || KINDS[item.kind].colour;
/* a kind's label as it reads inside a sentence */
export const inSentence = (kind: KindName): string => sentence(KINDS[kind].label);
