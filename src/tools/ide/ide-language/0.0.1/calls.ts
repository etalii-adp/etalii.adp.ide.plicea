/* The calls of every language tool (etalii.adp spec 126, contracts/language-calls.md): made here once, so they are the
   same for every language, and a language tool's service hands them on as its own. A page tells the text of the files
   it shows and asks what the editor shows about a place; the agent asks what was found and how the service is. Files
   are addresses from the project's root, lines and columns count from 1, and `version` is the page's count of the text
   it shows: an answer about another text than the session knows is nothing. */
import type { AgentParameters } from '../../../../core/platform/service/agent';
import type { ToolCalls, ToolServiceHost } from '../../../../core/platform/service/tool-service';
import { foundSaid, stateSaid } from './functions';
import type { LanguageAction, LanguageMark, LanguageSaid, LanguageStateOf } from './served';
import {
  languageAsk,
  languageClosed,
  languageFile,
  languageMarks,
  languageRestart,
  languageState,
  languageText,
  languageTrust,
  languageWays,
} from './sessions';
import { asText } from '../../../../core/platform/as-text';

const FILE = {
  type: 'string',
  description: 'The file, by its address from the root of the project, with forward slashes.',
  minLength: 1,
  maxLength: 1000,
} as const;
const LINE = { type: 'integer', description: 'The line, counted from 1.', minimum: 1, maximum: 10_000_000 } as const;
const COLUMN = {
  type: 'integer',
  description: 'The column, counted from 1.',
  minimum: 1,
  maximum: 10_000_000,
} as const;
const VERSION = {
  type: 'integer',
  description: 'The count of the text the page shows.',
  minimum: 0,
  maximum: Number.MAX_SAFE_INTEGER,
} as const;
/* the most text of one file a page tells: a larger file gets no help */
export const MOST_TEXT = 2_000_000;
const TEXT = { type: 'string', description: 'The whole text of the file.', maxLength: MOST_TEXT } as const;

const NONE: AgentParameters = { type: 'object', properties: {} };
const SHOWN: AgentParameters = {
  type: 'object',
  properties: { file: FILE, text: TEXT, version: VERSION },
  required: ['file', 'text', 'version'],
};
const PLACE: AgentParameters = {
  type: 'object',
  properties: { file: FILE, line: LINE, column: COLUMN, version: VERSION },
  required: ['file', 'line', 'column'],
};

const RENAME: AgentParameters = {
  type: 'object',
  properties: {
    file: FILE,
    line: LINE,
    column: COLUMN,
    to: { type: 'string', description: 'The new name.', minLength: 1, maxLength: 500 },
    apply: {
      type: 'boolean',
      description:
        'True to change the files. False to list the files that would change, and how many places in each, without changing anything.',
    },
  },
  required: ['file', 'line', 'column', 'to', 'apply'],
};

const FIX: AgentParameters = {
  type: 'object',
  properties: {
    file: FILE,
    line: LINE,
    column: COLUMN,
    version: VERSION,
    fix: {
      type: 'string',
      description: 'The number of the fix, as the list of fixes of this place gives it, such as 2 or 4.1.',
      maxLength: 30,
    },
    title: {
      type: 'string',
      description: 'The title of the fix, as the list gives it: a fix whose title is another by now is not applied.',
      minLength: 1,
      maxLength: 500,
    },
    apply: {
      type: 'boolean',
      description:
        'True to change the files. False to list the files that would change, and how many places in each, without changing anything.',
    },
  },
  required: ['file', 'line', 'column', 'fix', 'title', 'apply'],
};

interface Shown {
  readonly file: string;
  readonly text: string;
  readonly version: number;
}
interface Place {
  readonly file: string;
  readonly line: number;
  readonly column: number;
  readonly version?: number;
}

/** A place in a file of the project. */
export interface LanguagePlace {
  readonly file: string;
  readonly line: number;
  readonly column: number;
}
/** What `describe` answers: what the language service says of a place, as plain text. */
export interface LanguageDescribed {
  readonly text: string;
  readonly from?: { readonly line: number; readonly column: number };
  readonly to?: { readonly line: number; readonly column: number };
}
/** What `complete` answers: what can be written at a place, and whether there is more than was answered. */
export interface LanguageCompleted {
  readonly items: ReadonlyArray<{
    readonly label: string;
    readonly detail?: string;
    readonly insert: string;
    readonly from: { readonly line: number; readonly column: number };
    readonly to: { readonly line: number; readonly column: number };
  }>;
  readonly more: boolean;
}
/* the most that is answered at once */
export const MOST_ITEMS = 100;
export const MOST_PLACES = 500;
const MOST_DESCRIBED = 20_000;

/* ---- what the protocol answers, read ------------------------------------------------------------------------------ */

interface Position {
  readonly line: number;
  readonly character: number;
}
interface Range {
  readonly start: Position;
  readonly end: Position;
}
const placeOf = ({ line, character }: Position) => ({ line: line + 1, column: character + 1 });
const isRange = (range: unknown): range is Range =>
  typeof (range as Partial<Range> | undefined)?.start?.line === 'number' &&
  typeof (range as Partial<Range>).end?.line === 'number';

type Marked = string | { readonly kind?: string; readonly language?: string; readonly value?: string };
const plain = (one: Marked): string => (typeof one === 'string' ? one : (one.value ?? ''));

function describedOf(answer: unknown): LanguageDescribed | null {
  const hover = answer as { contents?: Marked | readonly Marked[]; range?: unknown } | null;
  if (!hover?.contents) {
    return null;
  }
  const contents = hover.contents;
  const text = (
    Array.isArray(contents) ? (contents as readonly Marked[]).map(plain).join('\n\n') : plain(contents as Marked)
  )
    .trim()
    .slice(0, MOST_DESCRIBED);
  if (!text) {
    return null;
  }
  return { text, ...(isRange(hover.range) ? { from: placeOf(hover.range.start), to: placeOf(hover.range.end) } : {}) };
}

interface Item {
  readonly label?: unknown;
  readonly detail?: unknown;
  readonly insertText?: unknown;
  readonly sortText?: unknown;
  readonly textEdit?: { readonly newText?: unknown; readonly range?: unknown; readonly replace?: unknown };
}
/* where the word under a place begins, in its line: what an item with no place of its own takes the place of */
function wordStart(text: string | undefined, place: Place): number {
  const line = text?.split('\n')[place.line - 1] ?? '';
  let column = Math.min(place.column, line.length + 1);
  while (column > 1 && /[\p{L}\p{N}_$-]/u.test(line[column - 2] ?? '')) {
    column--;
  }
  return column;
}
function completedOf(answer: unknown, place: Place, text: string | undefined): LanguageCompleted {
  const list = answer as { isIncomplete?: boolean; items?: readonly Item[] } | readonly Item[] | null;
  const all = (
    Array.isArray(list) ? list : ((list as { items?: readonly Item[] } | null)?.items ?? [])
  ) as readonly Item[];
  const sorted = all
    .filter(item => typeof item.label === 'string' && item.label)
    .sort((one, other) =>
      String(one.sortText ?? one.label) < String(other.sortText ?? other.label)
        ? -1
        : String(one.sortText ?? one.label) > String(other.sortText ?? other.label)
          ? 1
          : 0,
    );
  const word = { line: place.line, column: wordStart(text, place) };
  const here = { line: place.line, column: place.column };
  return {
    items: sorted.slice(0, MOST_ITEMS).map(item => {
      const edit = item.textEdit;
      const range = isRange(edit?.range) ? edit.range : isRange(edit?.replace) ? edit.replace : undefined;
      const insert =
        typeof edit?.newText === 'string'
          ? edit.newText
          : typeof item.insertText === 'string'
            ? item.insertText
            : String(item.label);
      return {
        label: String(item.label).slice(0, 200),
        ...(typeof item.detail === 'string' && item.detail ? { detail: item.detail.slice(0, 500) } : {}),
        insert: insert.slice(0, 10_000),
        from: range ? placeOf(range.start) : word,
        to: range ? placeOf(range.end) : here,
      };
    }),
    more:
      sorted.length > MOST_ITEMS ||
      (!Array.isArray(list) && !!(list as { isIncomplete?: boolean } | null)?.isIncomplete),
  };
}

interface Located {
  readonly uri?: string;
  readonly range?: unknown;
  readonly targetUri?: string;
  readonly targetSelectionRange?: unknown;
  readonly targetRange?: unknown;
}
/* the places an answer names that are files of the project: what is outside it is left out (FR-019) */
function placesOf(answer: unknown, address: (uri: string) => string | undefined): LanguagePlace[] {
  const all = (
    answer === null || answer === undefined ? [] : Array.isArray(answer) ? answer : [answer]
  ) as readonly Located[];
  return all.slice(0, MOST_PLACES * 4).flatMap(one => {
    const uri = one.uri ?? one.targetUri;
    const range = one.range ?? one.targetSelectionRange ?? one.targetRange;
    const file = typeof uri === 'string' ? address(uri) : undefined;
    return file !== undefined && isRange(range) ? [{ file, ...placeOf(range.start) }] : [];
  });
}

/** What `rename` answers: the files a rename changes, with the places it changes in each, and whether it was applied. */
export interface LanguageRenamed {
  readonly files: ReadonlyArray<{ readonly file: string; readonly changes: number }>;
  readonly applied: boolean;
}
/* the most files one rename changes */
export const MOST_RENAMED = 2000;

interface TextEdit {
  readonly range?: unknown;
  readonly newText?: unknown;
}
interface Edited {
  readonly kind?: unknown;
  readonly textDocument?: { readonly uri?: unknown };
  readonly edits?: readonly TextEdit[];
}
/* What a rename changes, by file of the project: read from either form the protocol answers it in. A rename that
   reaches a file outside the project, or that makes, moves or removes a file, is refused as a whole: it is all of it
   or nothing (FR-017). */
function editsOf(
  answer: unknown,
  address: (uri: string) => string | undefined,
  what = 'rename',
): Map<string, TextEdit[]> {
  const edit = answer as {
    changes?: Readonly<Record<string, readonly TextEdit[]>>;
    documentChanges?: readonly Edited[];
  } | null;
  const byUri: Array<[string, readonly TextEdit[]]> = [];
  for (const one of edit?.documentChanges ?? []) {
    if (one.kind !== undefined || typeof one.textDocument?.uri !== 'string') {
      throw new Error(`The ${what} would make, move or remove a file, which is not done here. Nothing was changed.`);
    }
    byUri.push([one.textDocument.uri, one.edits ?? []]);
  }
  if (!edit?.documentChanges) {
    byUri.push(...Object.entries(edit?.changes ?? {}));
  }
  const byFile = new Map<string, TextEdit[]>();
  for (const [uri, edits] of byUri) {
    if (!edits.length) {
      continue;
    }
    const file = address(uri);
    if (file === undefined) {
      throw new Error(
        `The ${what} would change ${uri.replace(/^file:\/\//, '')}, which is outside the project. Nothing was changed.`,
      );
    }
    byFile.set(file, [...(byFile.get(file) ?? []), ...edits]);
  }
  if (byFile.size > MOST_RENAMED) {
    throw new Error(`The ${what} would change ${byFile.size} files, more than ${MOST_RENAMED}. Nothing was changed.`);
  }
  return byFile;
}
/* a text with the edits of a rename made in it; refused where they are no places of it, or two of them overlap */
function edited(file: string, text: string, edits: readonly TextEdit[]): string {
  const starts = [0];
  for (let at = text.indexOf('\n'); at >= 0; at = text.indexOf('\n', at + 1)) {
    starts.push(at + 1);
  }
  const offset = ({ line, character }: Position): number =>
    line >= starts.length ? text.length : Math.min(starts[line] + character, starts[line + 1] ?? text.length);
  const placed = edits
    .map(one => {
      if (!isRange(one.range) || typeof one.newText !== 'string') {
        throw new Error(`The language service answered a change of ${file} that cannot be read. Nothing was changed.`);
      }
      return { from: offset(one.range.start), to: offset(one.range.end), text: one.newText };
    })
    .sort((one, other) => other.from - one.from || other.to - one.to);
  let now = text;
  let before = text.length;
  for (const one of placed) {
    if (one.to < one.from || one.to > before) {
      throw new Error(`The language service answered changes of ${file} that overlap. Nothing was changed.`);
    }
    now = now.slice(0, one.from) + one.text + now.slice(one.to);
    before = one.from;
  }
  return now;
}

/* ---- the ways to put something right ------------------------------------------------------------------------------ */

/** A way a language service offers at a place: one that puts right what it found there (a fix), or another change of
    the code there. It has a number in the list of its place, as `2` or, within a group, `4.1`; a group has ways of its
    own and is none itself. */
export interface LanguageFix {
  readonly id: string;
  readonly title: string;
  readonly kind: 'fix' | 'change';
  readonly nested?: readonly LanguageFix[];
}
/** What `fixes` answers. */
export interface LanguageFixes {
  readonly fixes: readonly LanguageFix[];
}
/* the most ways of one place, and of one group in it */
export const MOST_FIXES = 60;
const MOST_DEEP = 5;

/* the ways a language service answered, as they are listed, each beside what the language service said: a way that
   is switched off, that has no title, or whose title says it asks more first (it ends in three dots: a dialog its
   editor would show) is left out, and so is a group with nothing in it */
function listedWays(
  ways: readonly unknown[],
  said: LanguageSaid,
  path = '',
  depth = 0,
): Array<{ readonly fix: LanguageFix; readonly way: LanguageAction; readonly within: ReturnType<typeof listedWays> }> {
  const fixing = said.program?.fixes;
  const listed: ReturnType<typeof listedWays> = [];
  for (const one of ways) {
    const way = one as LanguageAction | null;
    const title = typeof way?.title === 'string' ? way.title.trim() : '';
    if (!way || !title || way.disabled || /(\.\.\.|…)$/.test(title) || listed.length >= MOST_FIXES) {
      continue;
    }
    const id = `${path}${listed.length + 1}`;
    const nested = depth < MOST_DEEP ? fixing?.nested?.(way) : undefined;
    const within = nested ? listedWays(nested, said, `${id}.`, depth + 1) : [];
    if (nested ? !within.length : !!way.command && !way.edit && way.data === undefined) {
      /* a way that is only a command of its own editor: nothing Plicea can do */
      continue;
    }
    const kind = asText(way.kind).startsWith('quickfix') ? 'fix' : 'change';
    listed.push({
      fix: { id, title: title.slice(0, 500), kind, ...(nested ? { nested: within.map(inner => inner.fix) } : {}) },
      way,
      within,
    });
  }
  return listed;
}
function wayOf(
  listed: ReturnType<typeof listedWays>,
  id: string,
): { fix: LanguageFix; way: LanguageAction } | undefined {
  for (const one of listed) {
    if (one.fix.id === id) {
      return one;
    }
    if (id.startsWith(`${one.fix.id}.`)) {
      return wayOf(one.within, id);
    }
  }
  return undefined;
}
/* the ways of a place, one a line, as the agent reads them */
function fixesSaid(fixes: readonly LanguageFix[], indent = ''): string[] {
  return fixes.flatMap(one => [
    `${indent}${one.id} ${one.title}${one.nested ? ':' : one.kind === 'fix' ? ' (fix)' : ''}`,
    ...fixesSaid(one.nested ?? [], `${indent}  `),
  ]);
}

/* ---- the calls -------------------------------------------------------------------------------------------------- */

/** The calls of a language tool, for the language it says. */
export function languageCalls(said: LanguageSaid): ToolCalls {
  const label = said.name;
  /* how an answer is said to the agent: in its words, and where it holds nothing, why, where that is because the
     language service does not run (FR-042) */
  const orWhyNot = <R>(words: (answer: R) => string | undefined, nothing: string) => ({
    said: (answer: R): string => words(answer) || nothing,
    saidWith: async (answer: R, _: unknown, host: ToolServiceHost): Promise<string> => {
      const told = words(answer);
      if (told) {
        return told;
      }
      const state = await languageState(said, host);
      return state.state === 'running' ? nothing : stateSaid(state);
    },
  });
  return {
    state: {
      title: `Say how the ${label} language service is`,
      arguments: NONE,
      run: (_: Record<string, never>, host): Promise<LanguageStateOf> => languageState(said, host),
      agent: {
        description: `Says how the ${label} language service of the project is: whether it runs, why not where it does not, its version and what it can answer. It starts nothing.`,
        meta: { title: `State of ${label}`, effect: { does: 'reads', repeatable: true } },
        said: stateSaid,
      },
    },
    opened: {
      title: `Tell the ${label} language service a file is shown`,
      arguments: SHOWN,
      run: async ({ file, text, version }: Shown, host) => {
        await languageText(said, host, file, text, version);
        return null;
      },
    },
    typed: {
      title: `Tell the ${label} language service what was typed`,
      arguments: SHOWN,
      run: async ({ file, text, version }: Shown, host) => {
        await languageText(said, host, file, text, version);
        return null;
      },
    },
    closed: {
      title: `Tell the ${label} language service a file is no longer shown`,
      arguments: { type: 'object', properties: { file: FILE }, required: ['file'] },
      run: ({ file }: { file: string }, host) => {
        languageClosed(said, host, file);
        return null;
      },
    },
    describe: {
      title: `Describe a place in a ${label} file`,
      arguments: PLACE,
      run: async (place: Place, host): Promise<LanguageDescribed | null> => {
        const asked = await languageAsk(said, host, 'describe', 'textDocument/hover', place);
        return asked ? describedOf(asked.answer) : null;
      },
      agent: {
        description: `Says what the ${label} language service knows of the name at a place in a file: its kind, its type and its documentation.`,
        meta: { title: `Describe in ${label}`, effect: { does: 'reads', repeatable: true } },
        ...orWhyNot(
          (answer: LanguageDescribed | null) => answer?.text,
          'The language service says nothing of this place.',
        ),
      },
    },
    complete: {
      title: `Complete at a place in a ${label} file`,
      arguments: PLACE,
      run: async (place: Place, host): Promise<LanguageCompleted> => {
        const asked = await languageAsk(said, host, 'complete', 'textDocument/completion', place, {
          context: { triggerKind: 1 },
        });
        return asked
          ? completedOf(asked.answer, place, await languageFile(said, host, place.file))
          : { items: [], more: false };
      },
    },
    definition: {
      title: `Find the definition of a name in a ${label} file`,
      arguments: PLACE,
      run: async (place: Place, host): Promise<LanguagePlace[]> => {
        const asked = await languageAsk(said, host, 'definition', 'textDocument/definition', {
          ...place,
          version: undefined,
        });
        return asked ? placesOf(asked.answer, asked.address).slice(0, MOST_PLACES) : [];
      },
      agent: {
        description: `Says where the name at a place in a ${label} file is defined, as files of the project with a line and a column. A definition outside the project is left out.`,
        meta: { title: `Definition in ${label}`, effect: { does: 'reads', repeatable: true } },
        ...orWhyNot(
          (answer: readonly LanguagePlace[]) => answer.map(one => `${one.file}:${one.line}:${one.column}`).join('\n'),
          'No definition in the project was found.',
        ),
      },
    },
    uses: {
      title: `Find the uses of a name in a ${label} file`,
      arguments: PLACE,
      run: async (place: Place, host): Promise<Array<LanguagePlace & { text: string }>> => {
        const asked = await languageAsk(
          said,
          host,
          'uses',
          'textDocument/references',
          { ...place, version: undefined },
          { context: { includeDeclaration: true } },
          30_000,
        );
        if (!asked) {
          return [];
        }
        const places = placesOf(asked.answer, asked.address).slice(0, MOST_PLACES);
        const lines = new Map<string, string[]>();
        for (const file of new Set(places.map(one => one.file))) {
          lines.set(file, (await languageFile(said, host, file))?.split('\n') ?? []);
        }
        return places.map(one => ({
          ...one,
          text: (lines.get(one.file)?.[one.line - 1] ?? '').replace(/\r$/, '').trim().slice(0, 300),
        }));
      },
      agent: {
        description: `Lists where the name at a place in a ${label} file is used in the project, each with its file, line, column and the text of the line. At most ${MOST_PLACES} are answered.`,
        meta: { title: `Uses in ${label}`, effect: { does: 'reads', repeatable: true } },
        ...orWhyNot(
          (answer: ReadonlyArray<LanguagePlace & { text: string }>) =>
            answer.map(one => `${one.file}:${one.line}:${one.column}: ${one.text}`).join('\n'),
          'No use in the project was found.',
        ),
      },
    },
    rename: {
      title: `Rename a name in every ${label} file that uses it`,
      arguments: RENAME,
      run: async (
        { file, line, column, to, apply }: Place & { to: string; apply: boolean },
        host,
      ): Promise<LanguageRenamed> => {
        const asked = await languageAsk(
          said,
          host,
          'rename',
          'textDocument/rename',
          { file, line, column },
          { newName: to },
          30_000,
        );
        if (!asked) {
          const state = await languageState(said, host);
          throw new Error(
            state.state === 'running'
              ? `The ${label} language service cannot rename here. Nothing was changed.`
              : `${stateSaid(state)} Nothing was changed.`,
          );
        }
        const byFile = editsOf(asked.answer, asked.address);
        const files = [...byFile]
          .map(([one, edits]) => ({ file: one, changes: edits.length }))
          .sort((one, other) => (one.file < other.file ? -1 : one.file > other.file ? 1 : 0));
        if (!files.length) {
          throw new Error('There is nothing to rename at this place.');
        }
        if (!apply) {
          return { files, applied: false };
        }
        const { rewrite } = host;
        if (!rewrite) {
          throw new Error('Files of the project cannot be changed from here. Nothing was changed.');
        }
        const texts: Record<string, string> = {};
        for (const [one, edits] of byFile) {
          const text = await languageFile(said, host, one);
          if (text === undefined) {
            throw new Error(`${one} cannot be read as text. Nothing was changed.`);
          }
          texts[one] = edited(one, text, edits);
        }
        await rewrite(`Rename to ${to}`, texts);
        return { files, applied: true };
      },
      agent: {
        description: `Renames the name at a place in a ${label} file, in every file of the project that uses it, as one step of the history that one Undo takes back. With apply false nothing is changed and the files that would change are listed. All files change or none: where one cannot be changed, nothing is.`,
        meta: {
          title: `Rename in ${label}`,
          effect: { does: 'changes', repeatable: false },
          when: 'To give a function, a type or a variable another name everywhere it is used, rather than editing each file.',
        },
        said: (answer: LanguageRenamed) =>
          `${answer.applied ? 'Changed' : 'Would change'} ${answer.files.length} ${answer.files.length === 1 ? 'file' : 'files'}:\n${answer.files
            .map(one => `${one.file}: ${one.changes} ${one.changes === 1 ? 'place' : 'places'}`)
            .join('\n')}`,
      },
    },
    fixes: {
      title: `List the fixes at a place in a ${label} file`,
      arguments: PLACE,
      run: async (place: Place, host): Promise<LanguageFixes> => {
        const asked = await languageWays(said, host, place);
        return { fixes: asked ? listedWays(asked.ways, said).map(one => one.fix) : [] };
      },
      agent: {
        description: `Lists the ways the ${label} language service offers at a place in a file: the fixes of what it found there, and other changes of the code there, each with its number and title. A line that ends in a colon is a group, whose ways are listed under it. Apply one with the fix function.`,
        meta: { title: `Fixes in ${label}`, effect: { does: 'reads', repeatable: true } },
        ...orWhyNot(
          (answer: LanguageFixes) => fixesSaid(answer.fixes).join('\n'),
          'The language service offers nothing at this place.',
        ),
      },
    },
    fix: {
      title: `Apply a fix at a place in a ${label} file`,
      arguments: FIX,
      run: async (
        { file, line, column, version, fix, title, apply }: Place & { fix: string; title: string; apply: boolean },
        host,
      ): Promise<LanguageRenamed> => {
        const asked = await languageWays(said, host, { file, line, column, version });
        if (!asked) {
          const state = await languageState(said, host);
          throw new Error(
            state.state === 'running'
              ? `The ${label} language service offers no fixes here. Nothing was changed.`
              : `${stateSaid(state)} Nothing was changed.`,
          );
        }
        const chosen = wayOf(listedWays(asked.ways, said), fix);
        if (!chosen || chosen.fix.nested || chosen.fix.title !== title.trim()) {
          throw new Error(
            `The fixes of this place are others by now: there is no fix ${fix} named "${title}". Nothing was changed.`,
          );
        }
        const { way } = chosen;
        const resolved = async (): Promise<unknown> =>
          (await said.program?.fixes?.change?.(way, asked.ask)) ??
          ((await asked.ask('codeAction/resolve', way)) as { edit?: unknown } | null)?.edit;
        const byFile = editsOf(way.edit ?? (await resolved()), asked.address, 'fix');
        const files = [...byFile]
          .map(([one, edits]) => ({ file: one, changes: edits.length }))
          .sort((one, other) => (one.file < other.file ? -1 : one.file > other.file ? 1 : 0));
        if (!files.length) {
          throw new Error(`"${title}" changes nothing here, or needs something Plicea does not do.`);
        }
        if (!apply) {
          return { files, applied: false };
        }
        const { rewrite } = host;
        if (!rewrite) {
          throw new Error('Files of the project cannot be changed from here. Nothing was changed.');
        }
        const texts: Record<string, string> = {};
        for (const [one, edits] of byFile) {
          const text = await languageFile(said, host, one);
          if (text === undefined) {
            throw new Error(`${one} cannot be read as text. Nothing was changed.`);
          }
          texts[one] = edited(one, text, edits);
        }
        await rewrite(chosen.fix.title, texts);
        return { files, applied: true };
      },
      agent: {
        description: `Applies one of the ways the ${label} language service offers at a place in a file, by its number and title as the fixes function lists them, as one step of the history that one Undo takes back. With apply false nothing is changed and the files that would change are listed. All files change or none.`,
        meta: {
          title: `Apply a fix in ${label}`,
          effect: { does: 'changes', repeatable: false },
          when: 'To put right what the language service found, as an unused name or a missing import, the way the language service itself does it.',
        },
        said: (answer: LanguageRenamed) =>
          `${answer.applied ? 'Changed' : 'Would change'} ${answer.files.length} ${answer.files.length === 1 ? 'file' : 'files'}:\n${answer.files
            .map(one => `${one.file}: ${one.changes} ${one.changes === 1 ? 'place' : 'places'}`)
            .join('\n')}`,
      },
    },
    findings: {
      title: `Say what the ${label} language service found`,
      arguments: {
        type: 'object',
        properties: {
          path: {
            type: 'string',
            description:
              'A file or a folder, by its address from the root of the project; empty for the whole project. What was found in it, or in every file under it, is answered.',
            maxLength: 1000,
          },
        },
        required: ['path'],
      },
      run: ({ path }: { path: string }, host) => languageMarks(said, host, path),
      agent: {
        description: `Lists the errors, warnings and remarks the ${label} language service found in a file or under a folder of the project, as the Problems show them. It starts the language service where it rests. A file is looked at for the answer where nobody has it open; under a folder, what the language service has not looked at yet is not listed.`,
        meta: { title: `Findings of ${label}`, effect: { does: 'reads', repeatable: true } },
        said: foundSaid,
      },
    },
    /* a person's answer alone: it is no function of the agent, and the host of a call the agent makes has no way to
       answer (FR-043) */
    trust: {
      title: `Say whether the project is trusted to run its code for the ${label} language service`,
      arguments: {
        type: 'object',
        properties: {
          trusted: { type: 'boolean', description: 'Whether the person trusts the project to run its own code.' },
        },
        required: ['trusted'],
      },
      run: async ({ trusted }: { trusted: boolean }, host) => {
        await languageTrust(said, host, trusted);
        return null;
      },
    },
    restart: {
      title: `Restart the ${label} language service`,
      arguments: NONE,
      run: async (_: Record<string, never>, host) => {
        await languageRestart(said, host);
        return null;
      },
    },
  };
}

export type { LanguageMark };
