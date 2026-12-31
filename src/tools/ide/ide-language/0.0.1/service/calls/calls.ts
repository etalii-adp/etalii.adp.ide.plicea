/* The calls of every language tool (etalii.adp spec 126, contracts/language-calls.md): made here once, so they are the
   same for every language, and a language tool's service hands them on as its own. A page tells the text of the files
   it shows and asks what the editor shows about a place; the agent asks what was found and how the service is. Files
   are addresses from the project's root, lines and columns count from 1, and `version` is the page's count of the text
   it shows: an answer about another text than the session knows is nothing. */
import type { Place } from '../../call-shapes';
import type { LanguageAction, LanguageMark, LanguageSaid } from '../../served';
import { asText } from '../../../../../../core/platform/texts/as-text';
import { nth } from '../../../../../../core/platform/present';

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

/* What a language server says of a word, as the page shows it. */
export function describedOf(answer: unknown): LanguageDescribed | null {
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
/* What a language server offers to complete, as the page shows it. */
export function completedOf(answer: unknown, place: Place, text: string | undefined): LanguageCompleted {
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
export function placesOf(answer: unknown, address: (uri: string) => string | undefined): LanguagePlace[] {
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
export function editsOf(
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
export function edited(file: string, text: string, edits: readonly TextEdit[]): string {
  const starts = [0];
  for (let at = text.indexOf('\n'); at >= 0; at = text.indexOf('\n', at + 1)) {
    starts.push(at + 1);
  }
  const offset = ({ line, character }: Position): number =>
    line >= starts.length ? text.length : Math.min(nth(starts, line) + character, starts[line + 1] ?? text.length);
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
export function listedWays(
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
/* One fix a language server offers. */
export function wayOf(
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
export function fixesSaid(fixes: readonly LanguageFix[], indent = ''): string[] {
  return fixes.flatMap(one => [
    `${indent}${one.id} ${one.title}${one.nested ? ':' : one.kind === 'fix' ? ' (fix)' : ''}`,
    ...fixesSaid(one.nested ?? [], `${indent}  `),
  ]);
}

export type { LanguageMark };
