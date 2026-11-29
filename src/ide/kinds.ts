/* The kinds of item a solution holds, as the catalogue gives them: label, icon, colour, stored form, tool. WORD says
   what each tool is called. */
import { storage } from './storage';
import type { KindInfo, KindName, ToolName } from './types';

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
/* a kind's label as it reads inside a sentence: without its capital, unless it starts with a name */
export const inSentence = (kind: KindName): string => {
  const label = KINDS[kind].label;
  return /^(AI|C#|Python) /.test(label) ? label : label[0].toLowerCase() + label.slice(1);
};
