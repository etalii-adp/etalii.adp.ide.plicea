/* What the readers of source share: a type as the source says it, whatever the language, and the small steps a reading
   of a text is made of. A language reads its own source (the tool of each has its reader), and hands the canvas the
   types it found as these. */
import { nth } from '../../../../core/platform/present';

/** What a type, a module or a function can be, in every language: each has a box of UML of the same name (figures.ts). */
export const FORMS = [
  'class',
  'record',
  'struct',
  'interface',
  'trait',
  'enum',
  'union',
  'type',
  'delegate',
  'function',
  'module',
] as const;
export type TypeForm = (typeof FORMS)[number];
export const isTypeForm = (value: unknown): value is TypeForm => FORMS.includes(value as TypeForm);

/** One type, module or function as the source says it. */
export interface SourceDeclaration {
  /* what it is known by in the file that declares it, with what it is in: Namespace.Outer.Name */
  readonly fullName: string;
  /* the namespace or module it is in, in words; empty where it is in none */
  readonly namespace: string;
  /* its name as it is written, with its type parameters: Box<T> */
  readonly name: string;
  /* what it is, one of FORMS */
  readonly form: TypeForm;
  /* the words before it that say more of it, as abstract, in the order they are written */
  readonly modifiers: readonly string[];
  /* what it derives from, implements or imports, as written */
  readonly bases: readonly string[];
  /* the names of the members others reach, functions with their () */
  readonly members: readonly string[];
  /* where its name is written, from 1 */
  readonly line: number;
}

export const lineAt = (text: string, offset: number): number => text.slice(0, offset).split('\n').length;

/* a > that is of an arrow (=> or ->), and closes nothing */
const isArrow = (code: string, at: number): boolean =>
  code[at] === '>' && (code[at - 1] === '=' || code[at - 1] === '-');

/** The place after the bracket that closes the one at a place; the end of the text where none does. */
export function closed(code: string, at: number, open: string, close: string): number {
  let depth = 0;
  for (let i = at; i < code.length; i++) {
    if (code[i] === open) {
      depth++;
    } else if (code[i] === close && !isArrow(code, i) && --depth === 0) {
      return i + 1;
    }
  }
  return code.length;
}
/** The same for a round, a square or a curly bracket, whichever is at the place. */
export function closedAny(code: string, at: number): number {
  const sort = '([{'.indexOf(code[at] ?? ' ');
  return sort < 0 ? at + 1 : closed(code, at, nth('([{', sort), nth(')]}', sort));
}
/** The place of the first character at or after a place that is no space. */
export function pastSpace(code: string, at: number): number {
  let i = at;
  while (i < code.length && /\s/.test(nth(code, i))) {
    i++;
  }
  return i;
}
/** The parts of a text between the marks (a comma, where none is given) that are in no bracket. */
export function parted(text: string, mark = ','): string[] {
  const parts: string[] = [];
  let depth = 0;
  let from = 0;
  for (let i = 0; i < text.length; i++) {
    if ('<([{'.includes(nth(text, i))) {
      depth++;
    } else if ('>)]}'.includes(nth(text, i)) && !isArrow(text, i)) {
      depth--;
    } else if (text[i] === mark && depth === 0) {
      parts.push(text.slice(from, i));
      from = i + 1;
    }
  }
  parts.push(text.slice(from));
  return parts.map(part => part.replace(/\s+/g, ' ').trim()).filter(Boolean);
}
/** The text before a mark, or all of it where the mark is not in it. */
export function before(text: string, mark: string): string {
  const at = text.indexOf(mark);
  return at < 0 ? text : text.slice(0, at);
}
/** The name of a file without its folders and what follows its last dot. */
export function baseOf(file: string): string {
  const name = file.slice(file.lastIndexOf('/') + 1);
  const dot = name.lastIndexOf('.');
  return dot > 0 ? name.slice(0, dot) : name;
}
/** The name of the folder a file is in; empty for one in no folder. */
export const folderOf = (file: string): string => file.split('/').at(-2) ?? '';

/* what the name of a module starts with, which no type can have in any language */
const MODULE = './';
/** A file as the module it is, by what it is called: what it takes from others, and what it offers them. Nothing where it
    offers nothing. */
export const moduleNamed = (name: string, bases: readonly string[], members: readonly string[]): SourceDeclaration[] =>
  members.length
    ? [
        {
          fullName: MODULE + name,
          namespace: '',
          name,
          form: 'module',
          modifiers: [],
          bases: [...new Set(bases)],
          members: [...new Set(members)],
          line: 1,
        },
      ]
    : [];
/** What a type or a module is called without what it is in: Namespace.Outer.Name is Name, crate::Name too, and Box<T>
    is kept as Box`1. */
export const shortName = (type: string): string =>
  type.startsWith(MODULE) ? type.slice(MODULE.length) : (type.split(/\.|::/).at(-1) ?? type).replace(/`\d+$/, '');
