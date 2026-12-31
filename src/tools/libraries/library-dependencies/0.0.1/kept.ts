/* The file of the diagram of an item: .dependencies.adp in a folder, and program.dependencies.adp beside program.cs
   (Peter, 2026-12-24), as YAML with an entry to a line. It holds what was read of the source the last time the diagram
   was calculated, so that it shows where the source cannot be read, as in the online version, and where a person moved
   the cards. A person may have changed it by hand, or git merged it, so it is read with care. */
import { Document, isCollection, parse, visit } from 'yaml';
import { isObject } from '../../../../core/platform/service/checking';
import { LIVES, NOTHING_READ, WAYS_IN, type Analysis, type Switch } from './analysis';
import { type KeptNote, type NotesIn, isKeptNote } from '../../../../core/platform/notes/notes';
import { knownAs } from '../../../../core/platform/fields';

/** What the file of the diagram ends with (src/core/platform/kind.ts, ToolNamed.keeps). */
export const KEEPS = '.dependencies.adp';

/* the levels the diagram is looked at on */
export const LEVELS = ['interfaces', 'both', 'classes'] as const;
export type Level = (typeof LEVELS)[number];

/* where a person moved a card to, on a level: its top left corner. With used it is so where only what that choice of the
   switches uses shows, which is a picture of its own (layout.ts, placedIn). */
export interface Placed {
  readonly level: Level;
  readonly card: string;
  readonly x: number;
  readonly y: number;
  readonly used?: Readonly<Record<string, string>>;
}
export interface DependenciesDocument extends Analysis {
  readonly language: string;
  /* the day the source was read */
  readonly read: string;
  readonly places: readonly Placed[];
  /* the free notes a person or the agent put beside the cards; notes are what the reader had to say (analysis.ts) */
  readonly freeNotes?: readonly KeptNote[];
}
/** How the diagram keeps its free notes. */
export const FREE_NOTES: NotesIn<DependenciesDocument> = {
  of: doc => doc.freeNotes ?? [],
  with: (doc, freeNotes) => Object.assign(doc, { freeNotes }),
};

const EMPTY: DependenciesDocument = { language: '', read: '', ...NOTHING_READ, places: [] };

const isText = (value: unknown): value is string => typeof value === 'string';
const isNumber = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value);

/* what is wrong with the entries of a list, by what each has to say; an entry that is right is kept */
type Says = (one: Record<string, unknown>) => string | undefined;
function entries(held: Record<string, unknown>, list: string, says: Says, found: string[]): unknown[] {
  const value = held[list];
  if (value === undefined || value === null) {
    return [];
  }
  if (!Array.isArray(value)) {
    found.push(`${list} is not a list`);
    return [];
  }
  return value.filter((one, at) => {
    const wrong = isObject(one) ? says(one) : 'is no entry with keys';
    if (wrong) {
      found.push(`entry ${at + 1} of ${list} ${wrong}`);
    }
    return !wrong;
  });
}
const text =
  (...keys: string[]): Says =>
  one => {
    const missing = keys.find(key => !isText(one[key]) || !one[key]);
    return missing && `has no ${missing}`;
  };
const isConditions = (value: unknown): boolean =>
  value === undefined ||
  (Array.isArray(value) &&
    value.every(
      one =>
        isObject(one) &&
        (Array.isArray(one.any)
          ? one.any.length > 0 && one.any.every(way => Array.isArray(way) && isConditions(way))
          : isText(one.switch) && Array.isArray(one.values) && one.values.every(isText)),
    ));
const conditional =
  (says: Says): Says =>
  one =>
    says(one) ??
    (isConditions(one.when)
      ? undefined
      : 'says its conditions in another form than switch and values, or any of several');
const isTake = (one: unknown): boolean =>
  isObject(one) &&
  isText(one.name) &&
  isText(one.type) &&
  isConditions(one.when) &&
  (one.by === undefined || (WAYS_IN as readonly unknown[]).includes(one.by));

const SAYS: Readonly<Record<string, Says>> = {
  types: one =>
    text('name', 'label', 'form')(one) ??
    (one.takes === undefined || (Array.isArray(one.takes) && one.takes.every(isTake))
      ? undefined
      : 'says what it takes in another form than name, type and by'),
  registrations: conditional(
    one =>
      text('service', 'how')(one) ??
      ((LIVES as readonly unknown[]).includes(one.life)
        ? undefined
        : `has a life that is none of ${LIVES.join(', ')}`) ??
      (one.gives === undefined || (isObject(one.gives) && Object.values(one.gives).every(isObject))
        ? undefined
        : 'gives something in another form'),
  ),
  roots: conditional(text('type')),
  switches: one =>
    text('switch', 'label')(one) ??
    (Array.isArray(one.values) && one.values.every(each => isObject(each) && isText(each.value) && isText(each.label))
      ? undefined
      : 'has no values'),
  notes: text('message'),
  freeNotes: one => (isKeptNote(one) ? undefined : 'has no id, text, colour, x, y, width or height'),
  places: one =>
    text('card')(one) ??
    ((LEVELS as readonly unknown[]).includes(one.level)
      ? undefined
      : `has a level that is none of ${LEVELS.join(', ')}`) ??
    (isNumber(one.x) && isNumber(one.y) ? undefined : 'has no x and y') ??
    (one.used === undefined || (isObject(one.used) && Object.values(one.used).every(isText))
      ? undefined
      : 'says what is used in another form than a value for each switch'),
};

/* A switch and its values as the file says them. What they are called there is the source's own, and no id of Plicea,
   so no key of the file says id. */
interface SwitchKept extends Omit<Switch, 'id' | 'values'> {
  readonly switch: string;
  readonly values: ReadonlyArray<{ readonly value: string; readonly label: string }>;
}
const switchKept = ({ id, values, ...one }: Switch): SwitchKept => ({
  switch: id,
  ...one,
  values: values.map(each => ({ value: each.id, label: each.label })),
});
const switchRead = ({ switch: id, values, ...one }: SwitchKept): Switch => ({
  id,
  ...one,
  values: values.map(each => ({ id: each.value, label: each.label })),
});

/** What the text of the file holds, and what of it is wrong, in words for the person who keeps it. What is wrong is left
    out of the document; a file that is no YAML holds nothing. */
export function readDependencies(source: string): {
  readonly document: DependenciesDocument;
  readonly wrong: readonly string[];
} {
  if (!source.trim()) {
    return { document: EMPTY, wrong: [] };
  }
  let held: unknown;
  try {
    held = parse(source);
  } catch (error) {
    return { document: EMPTY, wrong: [error instanceof Error ? error.message : String(error)] };
  }
  if (!isObject(held)) {
    return { document: EMPTY, wrong: ['It holds no keys'] };
  }
  const own = held;
  const wrong: string[] = [];
  /* a file without free notes, as most are, holds no list of them */
  const said = Object.entries(SAYS).filter(([list]) => list !== 'freeNotes' || list in own);
  const lists = Object.fromEntries(said.map(([list, says]) => [list, entries(own, list, says, wrong)]));
  return {
    document: {
      language: isText(own.language) ? own.language : '',
      read: isText(own.read) ? own.read : '',
      ...(isNumber(own.files) ? { files: own.files } : {}),
      ...knownAs<Omit<DependenciesDocument, 'language' | 'read' | 'files' | 'switches'>>(lists),
      switches: (lists.switches as SwitchKept[]).map(switchRead),
    },
    wrong,
  };
}

/** The text of the file for what was read. */
export function writeDependencies(document: DependenciesDocument): string {
  const { freeNotes = [], ...rest } = document;
  const types = document.types.map(({ takes, ...one }) => (takes?.length ? { ...one, takes } : one));
  const written = new Document({
    ...rest,
    types,
    switches: document.switches.map(switchKept),
    ...(freeNotes.length ? { freeNotes } : {}),
  });
  /* an entry of a list is one line, so that a change of the program is a change of its lines alone */
  visit(written, {
    Seq: (_, list) => {
      for (const one of list.items) {
        if (isCollection(one)) {
          one.flow = true;
        }
      }
      return visit.SKIP;
    },
  });
  return written.toString({ lineWidth: 0, flowCollectionPadding: true });
}

/** What a reader answered, as the document keeps it: the same lists, whatever it left out. */
export function analysisOf(answer: unknown): Analysis {
  const switches =
    isObject(answer) && Array.isArray(answer.switches) ? (answer.switches as Switch[]).map(switchKept) : [];
  const { document, wrong } = readDependencies(JSON.stringify(isObject(answer) ? { ...answer, switches } : answer));
  if (wrong.length) {
    throw new Error(`What was read of the source is not understood: ${wrong[0]}.`);
  }
  const { types, registrations, roots, notes, files } = document;
  const read = { types, registrations, roots, switches: document.switches, notes };
  return { ...(files === undefined ? {} : { files }), ...read };
}

/** The document after the source was read again: the cards a person moved stay where they are, as far as there still are
    such cards, and so do the notes. */
export function readAgain(
  was: DependenciesDocument,
  language: string,
  analysis: Analysis,
  day: string,
  cards: (analysis: Analysis) => ReadonlySet<string>,
): DependenciesDocument {
  const { files, ...lists } = analysis;
  const there = cards(analysis);
  const now: DependenciesDocument = {
    language,
    read: was.read,
    ...(files === undefined ? {} : { files }),
    ...lists,
    places: was.places.filter(
      one =>
        there.has(one.card) &&
        Object.entries(one.used ?? {}).every(([id, value]) =>
          analysis.switches.some(each => each.id === id && each.values.some(it => it.id === value)),
        ),
    ),
    ...(was.freeNotes?.length ? { freeNotes: was.freeNotes } : {}),
  };
  /* a source that reads as it did changes nothing of the file, not its day either */
  return writeDependencies(now) === writeDependencies(was) && was.read ? was : { ...now, read: day };
}
