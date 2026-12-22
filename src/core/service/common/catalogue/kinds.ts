/* The catalogue's kinds of item: what the kind is called in the files of a project, label, icon, colour, stored form,
   tool, and the kinds an item of the kind takes. With them, what each tool is called and the lists the tools offer a
   choice from. Each kind is what a tool says of itself, in the tool.ts of its folder under src/tools/adp-users. */
import type { MessageInitShape } from '@bufbuild/protobuf';
import { once, userTools } from '../../../loader/set';
import type { ToolKind } from '../../../platform/kind';
import type { KindSchema } from '../../../storage/gen/adp/storage/v1/catalogue_pb';
import { choicesOf, entryKeysOf } from './entry-keys';

type KindInit = MessageInitShape<typeof KindSchema>;

/* what each tool says of itself, read as any tool may say it: read when it is asked for, never while the module loads
   (modularity analysis F5) */
const TOOLS = (): readonly ToolKind[] => userTools().kinds;

/* The version every kind has now. A kind gets one of its own the day what is kept of its items changes. */
const VERSION = '0.0.1';
/* What a kind is called in the files of a project: a media type, adp/ and then what the kind belongs to and what it is,
   with a semantic version after an @. */
const typeOf = (called: string): string => `adp/${called}@${VERSION}`;

/* A kind as the contract has it, of what a tool says of itself. stored says how an item is kept: a file suffix, the
   files of its folder, or '@' for inside its parent's file. */
export const kindOf = ({
  name,
  called,
  label,
  icon,
  colour,
  stored,
  tool = '',
  takes = [],
  files,
  text,
  run,
  debugs = [],
  inherits,
  adopts,
  showsFiles,
  also = [],
  notes,
}: ToolKind): KindInit => ({
  name,
  type: typeOf(called),
  label,
  icon,
  colour,
  tool,
  takes: [...takes],
  storedSuffix: typeof stored === 'string' && stored !== '@' ? stored : '',
  storedFiles: typeof stored === 'object' ? [...stored] : [],
  storedInside: stored === '@',
  alsoSuffixes: typeof stored === 'string' && stored !== '@' ? [...also] : [],
  files: !!files,
  text: !!text,
  runs: !!run,
  debugs: [...debugs],
  inherits: !!inherits,
  adopts: !!adopts,
  shownEndings: [...(showsFiles?.endings ?? [])],
  shownKey: showsFiles?.key ?? '',
  notes: !!notes && !!text,
  /* the keys the entry of one of its files may carry beside the common ones (etalii.adp spec 117, FR-016) */
  entryKeys: entryKeysOf(typeOf(called)).map(({ key, schema }) => ({
    key,
    choices: [...choicesOf(schema)],
    title: schema.title ?? '',
  })),
});

export const kinds = once((): KindInit[] => TOOLS().map(kindOf));

/* what each tool is called: a diagram, a designer or an editor, as the kinds that open in it say */
export const words = once((): Record<string, string> =>
  Object.fromEntries(
    TOOLS()
      .filter(tool => tool.tool && tool.word)
      .map(tool => [tool.tool, tool.word]),
  ),
);

/* the lists a tool offers a choice from, as the tools have them, and what every canvas offers */
export const options = once((): Record<string, string[]> => ({
  ...Object.fromEntries(
    TOOLS().flatMap(tool => Object.entries(tool.options ?? {}).map(([name, list]) => [name, [...list]])),
  ),
  /* the colours a note on a canvas can have; a new note gets the first */
  'note-colours': ['yellow', 'green', 'teal', 'blue', 'purple', 'red', 'orange'],
}));

/* what a level takes when it does not say: the kinds that say they are taken everywhere */
export const defaultAccepts = once((): string[] =>
  TOOLS()
    .filter(tool => tool.everywhere)
    .map(tool => tool.name),
);

/* the kinds a real workspace shows from the text of their file, read-only, until their tool reads and writes real
   files: each says so itself */
export const shownFromText = once(
  (): ReadonlySet<string> =>
    new Set(
      TOOLS()
        .filter(tool => tool.shownFromText)
        .map(tool => tool.name),
    ),
);

/* the kinds a new item of which takes what its level takes */
export const inherits = once(
  (): ReadonlySet<string> =>
    new Set(
      TOOLS()
        .filter(tool => tool.inherits)
        .map(tool => tool.name),
    ),
);

/* the kinds a run of which waits for its turn: what Run All Tests runs */
export const queuedRuns = once(
  (): ReadonlySet<string> =>
    new Set(
      TOOLS()
        .filter(tool => tool.run === 'queued')
        .map(tool => tool.name),
    ),
);

/* the kind of the document a new project starts with, which says what the New Project wizard was told */
export const briefKind = once((): string => TOOLS().find(tool => tool.brief)?.name ?? '');
/* and its name */
export const BRIEF = 'Project brief';

/* whether the document of a kind is the text of its file as it is */
export const isText = (name: string): boolean => !!TOOLS().find(tool => tool.name === name)?.text;
