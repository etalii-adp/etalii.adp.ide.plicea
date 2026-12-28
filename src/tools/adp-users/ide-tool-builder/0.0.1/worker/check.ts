/* Checks the code of a tool as Plicea's own code is checked: the types of its files against Plicea's sources, and
   whether what it imports can be had where it runs. */
import type { CodeFinding, ToolCode } from '../format/work';
import { linkFindings } from './build';
import { type Compiler, type TypeScript, lineAt, optionsOf } from './compiler';
import { type Plicea, Tree } from './plicea';

const LANGUAGE = '/lib';
/* the folder the tree is in for the compiler, which asks for a folder that is not the root */
const ROOT = '/plicea';
const inTree = (path: string): string => path.slice(ROOT.length + 1);
/* what a tool may import whose types are not held: a package of npm Plicea lends without them, and what the tests have */
const UNTYPED = 'plicea-untyped.d.ts';
const packageOf = (name: string): string =>
  name
    .split('/')
    .slice(0, name.startsWith('@') ? 2 : 1)
    .join('/');
/* what the tests are written with, as the worker has it (run.ts) */
const TESTS = `
declare module 'node:test' {
  type Body = () => unknown;
  interface Test {
    (name: string, body?: Body): Promise<void>;
    (name: string, options: object, body: Body): Promise<void>;
  }
  export const test: Test;
  export const it: Test;
  export const describe: (name: string, body: () => void) => void;
  export const before: (body: Body) => void;
  export const after: (body: Body) => void;
  export const beforeEach: (body: Body) => void;
  export const afterEach: (body: Body) => void;
}
declare module 'node:assert/strict' {
  function assert(value: unknown, message?: string): asserts value;
  namespace assert {
    function ok(value: unknown, message?: string): asserts value;
    function equal<T>(actual: unknown, expected: T, message?: string): asserts actual is T;
    function notEqual(actual: unknown, expected: unknown, message?: string): void;
    function deepEqual<T>(actual: unknown, expected: T, message?: string): asserts actual is T;
    function notDeepEqual(actual: unknown, expected: unknown, message?: string): void;
    function match(actual: string, expected: RegExp, message?: string): void;
    function doesNotMatch(actual: string, expected: RegExp, message?: string): void;
    function throws(run: () => unknown, expected?: RegExp | object | string, message?: string): void;
    function doesNotThrow(run: () => unknown, message?: string): void;
    function rejects(run: Promise<unknown> | (() => Promise<unknown>), expected?: RegExp | object | string): Promise<void>;
    function fail(message?: string): never;
  }
  export default assert;
}
declare module 'plicea:*';
declare module 'package-texts:*';
declare module 'folder-texts:*' {
  export const texts: Readonly<Record<string, string>>;
}
`;

/* the syntax of the files of Plicea and of the language, which do not change while the worker runs */
const syntax = new Map<string, Compiler.SourceFile>();
/* the last program, which the next check of the same tool begins from */
let last: { readonly folder: string; readonly program: Compiler.Program } | undefined;

/* the libraries of the language are many, and what a file of one names is asked over and over */
const isFolder = (tree: Tree, path: string): boolean =>
  path === '/' || path === LANGUAGE || path === ROOT || (path.startsWith(`${ROOT}/`) && tree.hasFolder(inTree(path)));

/** Checks the types of the tool's own files; the texts of the language's libraries are by the names of their files. */
export function typeFindings(
  ts: TypeScript,
  known: Plicea,
  code: ToolCode,
  language: Readonly<Record<string, string>>,
): CodeFinding[] {
  const tree = new Tree(known, code);
  const untyped = `${[...known.lent.client, ...known.lent.service]
    .filter(name => !name.startsWith('src/') && !tree.has(`node_modules/${packageOf(name)}/package.json`))
    .map(name => `declare module '${name}';`)
    .join('\n')}\n${TESTS}`;
  const textOf = (path: string): string | undefined =>
    path.startsWith(`${LANGUAGE}/`)
      ? language[path.slice(LANGUAGE.length + 1)]
      : path === `${ROOT}/${UNTYPED}`
        ? untyped
        : path.startsWith(`${ROOT}/`)
          ? tree.text(inTree(path))
          : undefined;
  const own = new Map<string, Compiler.SourceFile>();
  const host: Compiler.CompilerHost = {
    fileExists: path => textOf(path) !== undefined,
    readFile: textOf,
    directoryExists: path => isFolder(tree, path),
    getSourceFile: (path, how) => {
      const mine = tree.own.has(inTree(path));
      const files = mine ? own : syntax;
      let file = files.get(path);
      if (!file) {
        const text = textOf(path);
        if (text === undefined) {
          return undefined;
        }
        const was = mine ? last?.program.getSourceFile(path) : undefined;
        file = was?.text === text ? was : ts.createSourceFile(path, text, how);
        files.set(path, file);
      }
      return file;
    },
    getDefaultLibFileName: of => `${LANGUAGE}/${ts.getDefaultLibFileName(of)}`,
    getDefaultLibLocation: () => LANGUAGE,
    getCurrentDirectory: () => ROOT,
    getCanonicalFileName: path => path,
    useCaseSensitiveFileNames: () => true,
    getNewLine: () => '\n',
    writeFile: () => undefined,
  };
  const roots = [...tree.own.keys()].filter(path => /\.tsx?$/.test(path)).map(path => `${ROOT}/${path}`);
  const program = ts.createProgram({
    rootNames: [`${ROOT}/${UNTYPED}`, ...roots],
    options: optionsOf(ts),
    host,
    ...(last?.folder === tree.folder ? { oldProgram: last.program } : {}),
  });
  last = { folder: tree.folder, program };
  return roots
    .filter(path => tree.isOwn(inTree(path)))
    .flatMap(path => {
      const file = program.getSourceFile(path);
      return file ? [...program.getSyntacticDiagnostics(file), ...program.getSemanticDiagnostics(file)] : [];
    })
    .map(({ file, start = 0, messageText, category, code: number }) => ({
      path: file ? inTree(file.fileName).slice(tree.folder.length + 1) : '',
      ...lineAt(file?.text ?? '', start),
      message: `${ts.flattenDiagnosticMessageText(messageText, '\n')} (TS${number})`,
      severity: category === ts.DiagnosticCategory.Error ? 'error' : 'warning',
    }));
}

/** All that is wrong in the code of a tool. */
export function codeFindings(
  ts: TypeScript,
  known: Plicea,
  code: ToolCode,
  language: Readonly<Record<string, string>>,
): CodeFinding[] {
  const found = [...typeFindings(ts, known, code, language), ...linkFindings(ts, known, code)];
  return found.sort((one, other) => one.path.localeCompare(other.path) || one.line - other.line);
}
