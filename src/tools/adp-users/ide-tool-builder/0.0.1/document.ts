/* What the Tool builder keeps of a tool that is being made: the <toolname>.adpt file (ADP Tool), in YAML, a property to
   a line (Peter, 2026-12-27). It is what the tool says of itself: what it is called, what kind of tool it is, what it
   is applied to, which tools it is made with and where it runs. The tool's own tool.ts is written from it
   (format/statement.ts), so that it is said in one place. The code of the tool is beside the file, in
   <tool>/<version>/. */
import type { ToolPlace } from '../../../../core/platform/kind';
import type { Purpose } from '../../../../core/platform/kind/wizard';

/** What a tool is: one of ADP's three kinds, or none of them, as a library or a tool that offers functions alone. */
export type ToolIs = 'diagram' | 'designer' | 'editor' | 'none';
export const TOOL_IS = ['diagram', 'designer', 'editor', 'none'] as const satisfies readonly ToolIs[];

/** What a tool is applied to: files, a folder, items of other kinds that a person adds it to, or nothing. */
export type AppliesTo = 'file' | 'folder' | 'items' | 'nothing';
export const APPLIES_TO = ['file', 'folder', 'items', 'nothing'] as const satisfies readonly AppliesTo[];

export interface Applies {
  to: AppliesTo;
  /** of a file: how its name ends (.recipe.yaml), or its whole name where the tool is for one file (Dockerfile) */
  file?: string;
  /** the other endings or names it may have */
  also?: string[];
  /** of a folder: the files in it that the tool keeps its document in; a folder without them is a level of its own */
  holds?: string[];
  /** of items: the kinds it is added to, each by its type (adp/structure-group), or git:repository */
  kinds?: string[];
  /** the kinds an item of it can hold, each by its name */
  takes?: string[];
  /** whether files, and groups and links, can be placed in an item of it */
  holdsFiles?: boolean;
  holdsGroups?: boolean;
  /** whether the document is the text of the file as it is */
  text?: boolean;
  /** whether a level that says nothing of what it takes takes it */
  everywhere?: boolean;
  /** whether a file that is there already can be made an item of it from its context menu */
  adopts?: boolean;
}

/** The colours an icon of Plicea can have. */
export const COLOURS = ['blue', 'green', 'red', 'yellow', 'purple', 'orange', 'teal', 'muted'] as const;
/** Where a tool can run. */
export const PLACES = ['web', 'local'] as const satisfies readonly ToolPlace[];

/** A tool this one is made with, and the versions of it that fit. */
export interface NeededTool {
  tool: string;
  range: string;
  optional?: boolean;
}

/** What the service of the tool reaches beyond the files of the project. */
export interface Reaches {
  commands?: string[];
  hosts?: string[];
  loopback?: boolean;
  anyHost?: boolean;
  configuredHosts?: boolean;
}

export interface BuilderDocument {
  builder: 1;
  name: string;
  tool: string;
  version: string;
  is: ToolIs;
  about: string;
  purpose: Purpose;
  keywords: string[];
  /** a word that says how far it is, as preview */
  tag?: string;
  icon: string;
  colour: string;
  /** the tool it was made of, where it is a new version of one or was derived from it */
  from?: { tool: string; version: string };
  applies: Applies;
  runsOn: ToolPlace[];
  needs: NeededTool[];
  reaches?: Reaches;
  /** what the names of its agent functions begin with; made of the tool id where it is not said */
  short?: string;
  /** where it stands in the catalogue */
  at?: number;
  /** what else its kind says (ToolKind) that the form has no field for, as a copy of a tool brings it */
  kind?: Record<string, unknown>;
  /** what else the tool says of itself (ToolShared) that the form has no field for */
  more?: Record<string, unknown>;
}

/** The versions of a tool Plicea comes with that a new tool is written for. */
export const RANGE = '>=0.0.1 <1.0.0';
const need = (tool: string, optional = false): NeededTool => ({
  tool,
  range: RANGE,
  ...(optional ? { optional: true } : {}),
});

/** What nearly every tool with a document reaches. */
export const usualNeeds = (): NeededTool[] => [
  need('ide-shell'),
  need('ide-hierarchy'),
  need('ide-properties'),
  need('ide-problems'),
  need('ide-settings'),
  need('ide-symbols'),
  need('ide-collaboration'),
  need('ide-agent', true),
  need('collaborate', true),
];

/** A name as the id of a tool: two or more words in lower case with dashes between them. */
export function idOf(name: string): string {
  const words = name
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .match(/[a-z0-9]+/g);
  const id = (words ?? []).join('-').replace(/^[0-9-]+/, '');
  return !id ? 'new-tool' : id.includes('-') ? id : `${id}-tool`;
}

/** What a new one starts with, of the name it is given. */
export function newDocument(name = 'New tool'): BuilderDocument {
  const id = idOf(name);
  return {
    builder: 1,
    name: name.trim() || 'New tool',
    tool: id,
    version: '0.0.1',
    is: 'designer',
    about: '',
    purpose: 'think',
    keywords: [],
    icon: 'puzzle',
    colour: 'blue',
    applies: { to: 'file', file: `.${id}.yaml`, everywhere: true, adopts: true },
    runsOn: ['web', 'local'],
    needs: usualNeeds(),
  };
}
export const emptyDocument = (): BuilderDocument => newDocument();

/** What the names of its agent functions begin with. */
export const shortOf = (doc: Pick<BuilderDocument, 'short' | 'tool'>): string =>
  (doc.short ?? '').trim() || doc.tool.replace(/[^a-z0-9]/g, '');

/** The type of an item of it, as the .adp of a level names it. */
export const typeOf = (doc: Pick<BuilderDocument, 'tool'>): string => `adp/${doc.tool}`;

/** The folder of its code, from the folder the .adpt file is in. */
export const codeFolder = (doc: Pick<BuilderDocument, 'tool' | 'version'>): string => `${doc.tool}/${doc.version}`;

/** Whether a file of this name is one the tool is applied to. */
export function isFileOf({ applies }: Pick<BuilderDocument, 'applies'>, name: string): boolean {
  const ends = applies.to === 'file' ? [applies.file ?? '', ...(applies.also ?? [])] : (applies.holds ?? []);
  return ends.some(one => one && (applies.to === 'file' ? name.endsWith(one) : name === one));
}

const texts = (value: unknown): string[] => (Array.isArray(value) ? value.map(String) : []);
const isMap = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** A document as a file holds it, with what a person left out of it by hand put in, so that everything that reads one
    finds every part it asks for. What is of the wrong shape is said by the checks and read as if it were not there. */
export function whole(read: unknown): BuilderDocument {
  const given = isMap(read) ? read : {};
  const text = (key: string, otherwise: string): string =>
    typeof given[key] === 'string' || typeof given[key] === 'number' ? String(given[key]) : otherwise;
  const applies = isMap(given.applies) ? given.applies : {};
  return {
    ...given,
    builder: 1,
    name: text('name', ''),
    tool: text('tool', ''),
    version: text('version', '0.0.1'),
    is: TOOL_IS.find(one => one === given.is) ?? 'none',
    about: text('about', ''),
    purpose: text('purpose', 'think') as Purpose,
    keywords: texts(given.keywords),
    icon: text('icon', 'puzzle'),
    colour: text('colour', 'blue'),
    applies: {
      ...applies,
      to: APPLIES_TO.find(one => one === applies.to) ?? 'nothing',
      ...(applies.also === undefined ? {} : { also: texts(applies.also) }),
      ...(applies.holds === undefined ? {} : { holds: texts(applies.holds) }),
      ...(applies.kinds === undefined ? {} : { kinds: texts(applies.kinds) }),
      ...(applies.takes === undefined ? {} : { takes: texts(applies.takes) }),
    },
    runsOn: texts(given.runsOn).filter((one): one is ToolPlace => one === 'web' || one === 'local'),
    needs: (Array.isArray(given.needs) ? given.needs : []).filter(isMap).map(one => ({
      tool: typeof one.tool === 'string' ? one.tool : '',
      range: typeof one.range === 'string' ? one.range : RANGE,
      ...(one.optional === true ? { optional: true } : {}),
    })),
  };
}
