/* The code of files as JavaScript, each as a function of its own that a small loader runs when it is first asked for:
   what a package of the tool is written as, and what its tests run. */
import type { Compiler, TypeScript } from './compiler';
import type { Leads, Linked } from './link';
import { type Tree, holdsTexts } from './plicea';

const kept = new Map<string, { text: string; code: string; map: string }>();

/* the compiler ends what it writes with a line that names a map, which nothing here is at */
function withoutMap(code: string): string {
  const at = code.lastIndexOf('\n//# sourceMappingURL=');
  return at < 0 ? code : `${code.slice(0, at)}\n`;
}

/** The JavaScript of one file, as a module of CommonJS, with the map that leads back to its lines. */
export function emitted(ts: TypeScript, path: string, text: string): { code: string; map: string } {
  const was = kept.get(path);
  if (was?.text === text) {
    return was;
  }
  const { outputText, sourceMapText } = ts.transpileModule(text, {
    fileName: path,
    compilerOptions: {
      target: ts.ScriptTarget.ES2022,
      module: ts.ModuleKind.CommonJS,
      jsx: ts.JsxEmit.ReactJSX,
      jsxImportSource: 'preact',
      esModuleInterop: true,
      isolatedModules: true,
      sourceMap: true,
      /* with them the compiler asks for a base folder, which a file on its own has none of, and fails */
      resolvePackageJsonImports: false,
    } satisfies Compiler.CompilerOptions,
  });
  const made = { text, code: withoutMap(outputText), map: sourceMapText ?? '' };
  kept.set(path, made);
  return made;
}

/** What a file is as a module: its code, the value a JSON file holds, or the texts of a folder. */
export const moduleText = (ts: TypeScript, tree: Tree, path: string): string => {
  if (holdsTexts(path)) {
    return `exports.texts = ${JSON.stringify(tree.textsOf(path))};\n`;
  }
  const text = tree.text(path) ?? '';
  return path.endsWith('.json') ? `module.exports = ${text.trim() || 'null'};\n` : emitted(ts, path, text).code;
};

const isFile = (leads: Leads): leads is { readonly file: string } => 'file' in leads;

/** The files of a side as one text that says own(path), which answers what a file of it exports. */
export function bundled(ts: TypeScript, tree: Tree, { files }: Linked, lent: string): string {
  const paths = [...files.keys()];
  const at = new Map(paths.map((path, index) => [path, index]));
  const modules = paths.map(path => {
    const leads = [...(files.get(path) ?? [])].map(([named, to]) => [named, isFile(to) ? at.get(to.file) : to.lent]);
    return `/* ${path} */\n[${JSON.stringify(Object.fromEntries(leads))}, function (exports, require, module) {\n${moduleText(ts, tree, path)}}],`;
  });
  return `${lent}
const files = [
${modules.join('\n')}
];
const made = [];
function own(at) {
  if (!made[at]) {
    const module = (made[at] = { exports: {} });
    const [leads, run] = files[at];
    run.call(undefined, module.exports, named => {
      const to = leads[named];
      return typeof to === 'number' ? own(to) : lent(to);
    }, module);
  }
  return made[at].exports;
}
`;
}
