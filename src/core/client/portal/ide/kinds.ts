/* The kinds of item a solution holds, as the catalogue gives them: label, icon, colour, stored form, tool. WORD says
   what each tool is called. */
import { inSentence as sentence } from '../../../storage/rules/names-and-paths';
import { pageStorage } from './storage';
import type { Item, KindInfo, KindName, ToolName } from './types';
import { nonEmpty, present } from '../../../platform/present';

/* The kinds whose tool is switched off for the project that is open (the "Tools" page of the Settings dialog): their
   tool is not loaded, and an item of such a kind shows as its text, as a kind of no tool here does. */
let off: ReadonlySet<KindName> = new Set();
/* switches the tools of these kinds off, and every other back on; answers whether that changed anything */
export function switchOff(kinds: ReadonlySet<KindName>): boolean {
  const same = kinds.size === off.size && [...kinds].every(kind => off.has(kind));
  off = kinds;
  return !same;
}
/* whether the tool of a kind is switched off */
export const switchedOff = (kind: KindName): boolean => off.has(kind);

/* the kinds whose tool is on */
export const kindsOn = (): readonly KindInfo[] =>
  Object.values(pageStorage().catalogue.kinds).filter(kind => !off.has(kind.name));

/* The kinds whose tool does not run where Plicea does, as a tool that reads this computer in the online version: none is
   added here, and one that is there shows as its text. */
let notHere: ReadonlySet<KindName> = new Set();
/* takes them in; answers whether that changed anything */
export function keepOut(kinds: ReadonlySet<KindName>): boolean {
  const same = kinds.size === notHere.size && [...kinds].every(kind => notHere.has(kind));
  notHere = kinds;
  return !same;
}
/* why none of a kind can be added here, in words; nothing where one can */
export const notHereWhy = (kind: KindName): string | null =>
  notHere.has(kind) ? `${pageStorage().catalogue.kind(kind).label} does not run in this Plicea` : null;
/* the kinds of these that can be added here */
export const addable = (kinds: readonly KindName[]): readonly KindName[] => kinds.filter(kind => !notHere.has(kind));

/* a kind by its name; a kind the catalogue does not know shows as a plain file, and one whose tool is switched off as
   a text */
/* every member is answered by the handler below; the target is never read */
export const KINDS: Record<KindName, KindInfo> = new Proxy(
  {},
  {
    get: (_kinds, name) => {
      const kind = pageStorage().catalogue.kind(String(name) as KindName);
      return off.has(kind.name) && kind.tool && kind.tool !== 'code' ? { ...kind, tool: 'code', files: false } : kind;
    },
  },
);
/* the kinds an item of which can be started, in the order of the catalogue: the Run menu lists their items */
export const startedKinds = (): readonly KindName[] =>
  Object.values(pageStorage().catalogue.kinds)
    .filter(kind => kind.runs)
    .map(kind => kind.name);
/* the kinds that open in a tool of their own, which a project can switch off, by their labels */
export const toolKinds = (): readonly KindInfo[] =>
  Object.values(pageStorage().catalogue.kinds)
    .filter(kind => kind.tool && kind.tool !== 'code')
    .sort((one, other) => one.label.localeCompare(other.label));
/* every member is answered by the handler below; the target is never read */
const NO_WORDS: Record<ToolName, string> = { code: '', form: '', check: '', flow: '' };
export const WORD: Readonly<Record<ToolName, string>> = new Proxy(NO_WORDS, {
  get: (_words, tool) => pageStorage().catalogue.words[tool as ToolName] ?? '',
});

/* the kinds a level takes: what it says itself, or what every level takes */
export const acceptsOf = (level: { accepts?: readonly KindName[] | undefined }): readonly KindName[] =>
  level.accepts ?? pageStorage().catalogue.defaultAccepts;
/* the colour the icon of an item is drawn in: the one that was chosen for it, or else the one of its kind. A file of
   the File System view is of no kind. */
export const iconColour = (item: Pick<Item, 'kind' | 'colour' | 'pseudo'>): string =>
  item.pseudo ? 'muted' : (nonEmpty(item.colour) ?? present(KINDS[item.kind], 'KINDS[item.kind]').colour);
/* a kind's label as it reads inside a sentence */
export const inSentence = (kind: KindName): string => sentence(present(KINDS[kind], 'KINDS[kind]').label);
