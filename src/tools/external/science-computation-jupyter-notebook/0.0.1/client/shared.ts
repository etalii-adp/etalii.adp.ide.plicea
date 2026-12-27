/* A notebook as the editor reads it whenever it is drawn: the notebook of its text and what is wrong in it. The last text
   read is kept, so that the many draws of one text (a hover, a choice, another's pointer) read it once. */
import { findingsOfNotebook, type Finding } from '../format/validate';
import { readNotebook, type Notebook } from '../format/model';
import type { Language } from '../../../../../core/platform/client/language';

export interface Read {
  readonly text: string;
  readonly notebook: Notebook;
  readonly findings: readonly Finding[];
}

let last: Read | undefined;

/** A text read and checked; the same answer for the same text as the time before. */
export function readOf(text: string): Read {
  if (last?.text === text) {
    return last;
  }
  const notebook = readNotebook(text);
  last = { text, notebook, findings: findingsOfNotebook(notebook) };
  return last;
}

/** The text an edit makes, unless the notebook format would refuse the notebook afterwards for something it did not
    refuse before (etalii.adp spec 123, FR-013): then the edit is refused, with the format's reason, which the Problems
    say. An edit of a notebook that is wrong already may leave it as wrong as it was, or less. */
export function guarded(before: string, after: string): string {
  if (after === before) {
    return after;
  }
  const errors = (text: string): Finding[] => readOf(text).findings.filter(one => one.severity === 'error');
  const had = new Set(errors(before).map(one => `${one.path} ${one.message}`));
  const made = errors(after).find(one => !had.has(`${one.path} ${one.message}`));
  if (made) {
    throw new Error(`${made.message} The notebook format refuses that, so the change was not made.`);
  }
  return after;
}

/** What an error that refused something says. */
export const saidOf = (error: unknown): string => (error instanceof Error ? error.message : String(error));

/* What names a cell to the editor: its id where it has one, else its place as @3 (from 0), as Link and search know it
   (service/items/items.ts), so that a link that opens the notebook chooses its cell. Several chosen cells are their
   names joined, as the kit's selection keeps them. */
export const cellKey = (cell: { id: string | undefined; index: number }): string =>
  cell.id && /^[a-zA-Z0-9-_]{1,64}$/.test(cell.id) ? cell.id : `@${cell.index}`;

/** The index of the cell a key names, in a notebook as it is now. */
export function indexOfKey(notebook: Notebook, key: string): number | undefined {
  if (key.startsWith('@')) {
    const index = Number(key.slice(1));
    return Number.isInteger(index) && index >= 0 && index < notebook.cells.length ? index : undefined;
  }
  const at = notebook.cells.findIndex(cell => cell.id === key);
  return at < 0 ? undefined : at;
}

/* The languages a notebook's code is coloured in (etalii.adp spec 123, FR-021), by the name its language_info or
   kernelspec gives: Python, R, Julia, JavaScript, TypeScript, SQL, Bash and C# at least; another is plain text. */
const HASH = /^(.*?)(?<!\S)(#.*)$/;
const SLASHES = /^(.*?)(?<!\S)(\/\/.*)$/;

const PYTHON: Language = {
  endings: ['.py'],
  words:
    'import|from|def|class|return|if|elif|else|for|while|in|is|not|and|or|with|as|yield|assert|raise|try|except|finally|pass|break|continue|lambda|global|nonlocal|async|await|del|None|True|False|print',
  comment: HASH,
};
const R: Language = {
  endings: ['.r'],
  words: 'function|if|else|for|while|repeat|in|next|break|return|library|require|TRUE|FALSE|NULL|NA|Inf|NaN',
  comment: HASH,
};
const JULIA: Language = {
  endings: ['.jl'],
  words:
    'function|end|if|elseif|else|for|while|in|return|using|import|module|struct|mutable|begin|let|do|try|catch|finally|const|true|false|nothing',
  comment: HASH,
};
const JAVASCRIPT: Language = {
  endings: ['.js'],
  words:
    'const|let|var|function|return|if|else|for|while|of|in|new|class|extends|import|export|from|async|await|try|catch|finally|throw|typeof|null|undefined|true|false|this',
  comment: SLASHES,
};
const TYPESCRIPT: Language = {
  ...JAVASCRIPT,
  endings: ['.ts'],
  words: `${JAVASCRIPT.words}|type|interface|enum|implements|readonly|as|keyof|never|unknown|any|string|number|boolean`,
};
const SQL: Language = {
  endings: ['.sql'],
  words:
    'select|from|where|group|by|order|having|join|left|right|inner|outer|on|as|and|or|not|in|is|null|insert|into|values|update|set|delete|create|table|with|limit|distinct|case|when|then|else|end|union|all',
  anyCase: true,
  comment: /^(.*?)(?<!\S)(--.*)$/,
};
const BASH: Language = {
  endings: ['.sh'],
  words: 'if|then|else|elif|fi|for|while|do|done|case|esac|in|function|return|export|local|echo|cd',
  comment: HASH,
};
const CSHARP: Language = {
  endings: ['.cs'],
  words:
    'using|namespace|class|record|struct|interface|public|private|protected|internal|static|readonly|void|var|new|return|if|else|for|foreach|while|in|async|await|true|false|null|string|int|double|bool',
  comment: SLASHES,
};

const BY_NAME: Readonly<Record<string, Language>> = {
  python: PYTHON,
  python3: PYTHON,
  r: R,
  julia: JULIA,
  javascript: JAVASCRIPT,
  typescript: TYPESCRIPT,
  sql: SQL,
  bash: BASH,
  sh: BASH,
  shell: BASH,
  'c#': CSHARP,
  csharp: CSHARP,
};

/** The language of a name a notebook gives, or none for plain text. */
export const languageNamed = (name: string): Language | undefined => BY_NAME[name.toLowerCase()];
