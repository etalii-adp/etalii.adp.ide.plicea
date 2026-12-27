/* What the Toolbox offers an OpenMath sheet (etalii.adp spec 122, FR-020 to FR-023): the ways Select and Card (a click on
   the plane puts a new card there and starts typing in it), and the symbols of the content dictionaries, one group for
   each subject (arithmetic, relations, logic, sets, calculus, linear algebra …), each entry a symbol drawn as the
   formula it makes with its empty places. A double click or a drop puts it at the caret of the formula being typed,
   else at the end of the step that is selected, else on a new card. The same symbols complete a \ typed in a formula,
   besides the commands of the library, so an entry and its \command always make the same. */
import type { ToolboxEntry, ToolboxGroup } from '../../../../../core/client/common/tool/kit';
import { SELECT } from '../../../../../core/client/common/tool/kit';
import {
  box,
  COMMANDS,
  emptyPlace,
  ombind,
  oma,
  oms,
  omv,
  rowOfOm,
  type Command,
  type Item,
  type Notations,
  type Om,
} from '../../../../libraries/library-math/0.0.1/public';
import { carriedIndex, SUBJECT_ORDER, type SymbolEntry } from '../format/dictionaries';
import { SHEET_CD } from '../format/sheet';
import { CARD_WAY } from '../../../../libraries/library-math/0.0.1/client/public';

const SYMBOL = 'om:';

/* how the ways are worked with on the plane, said with their names where the pointer rests */
export const SELECT_HINT =
  'Click a formula to type in it, click the edge of a card to select it, drag a card to move it, Shift-click to add to the selection, and drag over the empty plane to select with a frame. While typing: / makes a fraction, ^ and _ scripts, \\ a symbol by name (\\gcd, \\forall, \\int), Tab goes to the next empty place, Enter adds the next step, Shift+Enter a branch, Escape stops typing';
export const CARD_HINT = 'Click the plane to put a new card there and start typing its first formula';

/* the ways to work that the designer itself offers, beside the entries of the Toolbox that are drawn on the plane */
export const WAYS: readonly ToolboxGroup[] = [
  {
    title: 'Tools',
    two: true,
    entries: [
      { id: SELECT, label: 'Select', icon: 'cursor', colour: 'muted', key: 'V', hint: SELECT_HINT },
      { id: CARD_WAY, label: 'Card', icon: 'plus', colour: 'indigo', key: 'C', hint: CARD_HINT, draws: 'place' },
    ],
  },
];

/** The object an entry of a symbol makes: the symbol applied to as many empty places as it takes at least (one where
    it takes any number), a binder with a variable and an empty body, or the symbol alone. */
export function templateOf(symbol: SymbolEntry): Om {
  const head = oms(symbol.cd, symbol.name);
  if (symbol.role === 'binder') {
    return ombind(head, [omv('x')], emptyPlace());
  }
  if (symbol.role !== 'application' || (symbol.arity?.min === 0 && symbol.arity.max === 0)) {
    return head;
  }
  const count = Math.min(Math.max(symbol.arity?.min ?? 1, 1), 6);
  return oma(head, ...Array.from({ length: count }, emptyPlace));
}

/* the symbols the Toolbox offers: those of the carried dictionaries that are official and not of the canvas */
const offered = (): SymbolEntry[] =>
  carriedIndex().symbols.filter(
    symbol =>
      symbol.cd !== SHEET_CD &&
      symbol.role !== 'attribution' &&
      symbol.role !== 'semantic-attribution' &&
      symbol.role !== 'error',
  );

/* what each entry of a group says of itself, beside its drawing, which the template adds */
export type Entry = Omit<ToolboxEntry, 'drawing'> & { symbol: SymbolEntry };

const brief = (symbol: SymbolEntry): string => {
  const text = symbol.description.replace(/\s+/g, ' ').trim();
  const first = /^(.*?[.;])(\s|$)/.exec(text)?.[1] ?? text;
  return first.length > 160 ? `${first.slice(0, 157)}…` : first;
};

/** The groups of the Toolbox, one for each subject, the less used ones folded. */
export function entryGroups(): ReadonlyArray<{ title: string; folded?: boolean; entries: Entry[] }> {
  const index = carriedIndex();
  const bySubject = new Map<string, Entry[]>();
  for (const symbol of offered()) {
    const subject = index.dictionaries.get(symbol.cd)?.subject ?? 'Other';
    const entries = bySubject.get(subject) ?? [];
    entries.push({
      id: SYMBOL + `${symbol.cd}.${symbol.name}`,
      label: `${symbol.cd}.${symbol.name}`,
      hint: `${brief(symbol)} Double-click or drag into a formula, or type \\${commandName(symbol)}`,
      symbol,
    });
    bySubject.set(subject, entries);
  }
  const open = new Set(['Arithmetic', 'Relations', 'Logic', 'Calculus']);
  return [...bySubject.entries()]
    .sort((a, b) => rank(a[0]) - rank(b[0]))
    .map(([title, entries]) => ({ title, ...(open.has(title) ? {} : { folded: true }), entries }));
}
const rank = (subject: string): number => {
  const at = SUBJECT_ORDER.indexOf(subject);
  return at < 0 ? SUBJECT_ORDER.length : at;
};

/** The symbol of an entry of the Toolbox, by its id. */
export function symbolOfEntry(id: string | undefined): SymbolEntry | undefined {
  if (!id?.startsWith(SYMBOL)) {
    return undefined;
  }
  const [cd, name] = id.slice(SYMBOL.length).split('.');
  return cd && name ? carriedIndex().symbol(cd, name) : undefined;
}

/* the name a symbol is typed by after \: its name in letters, with its dictionary's letters before it where a command
   of the library has that name */
const taken = new Set(COMMANDS.map(command => command.name));
/* The name a symbol is typed by in a formula, with its content dictionary before it where another symbol has that
   name. */
export function commandName(symbol: SymbolEntry): string {
  const name = symbol.name.replace(/[^A-Za-z]/g, '');
  return taken.has(name) || !name ? `${symbol.cd.replace(/[^A-Za-z]/g, '')}${name}` : name;
}

/** The items an entry of a symbol puts in a formula. */
export const itemsOfSymbol = (symbol: SymbolEntry, notations: Notations): Item[] =>
  rowOfOm(templateOf(symbol), notations);

let commands: readonly Command[] | undefined;
/** The commands a \ typed completes to: the library's, then a command for each symbol of the dictionaries, which puts
    the symbol in with its empty places. */
export function commandsOf(notations: Notations): readonly Command[] {
  commands ??= [
    ...COMMANDS,
    ...offered().map(symbol => ({
      name: commandName(symbol),
      title: `${symbol.cd}.${symbol.name}`,
      made: {
        kind: 'structure' as const,
        item: () => box('group', [itemsOfSymbol(symbol, notations)], { tag: 'mrow' }),
        slot: 0,
      },
    })),
  ];
  return commands;
}
