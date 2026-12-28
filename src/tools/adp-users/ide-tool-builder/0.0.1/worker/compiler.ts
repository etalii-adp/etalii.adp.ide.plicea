/* The compiler of TypeScript as the worker has it, with the options the code of Plicea's tools is written under
   (tsconfig.json), and what a file imports. */
import type * as Compiler from 'typescript-6';

export type { Compiler };
export type TypeScript = typeof Compiler;

export const optionsOf = (ts: TypeScript): Compiler.CompilerOptions => ({
  target: ts.ScriptTarget.ES2022,
  module: ts.ModuleKind.ESNext,
  moduleResolution: ts.ModuleResolutionKind.Bundler,
  lib: ['lib.es2022.d.ts', 'lib.dom.d.ts', 'lib.dom.iterable.d.ts'],
  types: [],
  strict: true,
  exactOptionalPropertyTypes: true,
  noUncheckedIndexedAccess: true,
  noUnusedLocals: true,
  noUnusedParameters: true,
  noFallthroughCasesInSwitch: true,
  noImplicitOverride: true,
  isolatedModules: true,
  verbatimModuleSyntax: true,
  skipLibCheck: true,
  noEmit: true,
  allowImportingTsExtensions: true,
  resolveJsonModule: true,
  jsx: ts.JsxEmit.ReactJSX,
  jsxImportSource: 'preact',
});

/** An import of a file: what it names, the names it takes ('default', and '*' for all of it), and where it is. */
export interface Imported {
  readonly module: string;
  readonly names: readonly string[];
  /** true where it takes types alone, which no code is made of */
  readonly types: boolean;
  readonly at: number;
}

const taken = (clause: Compiler.ImportClause | undefined, ts: TypeScript): { names: string[]; types: boolean } => {
  if (!clause) {
    return { names: [], types: false };
  }
  const names: string[] = clause.name ? ['default'] : [];
  const bound = clause.namedBindings;
  let only = !clause.name;
  if (bound && ts.isNamespaceImport(bound)) {
    names.push('*');
    only = false;
  } else if (bound) {
    for (const one of bound.elements) {
      if (!one.isTypeOnly) {
        names.push((one.propertyName ?? one.name).text);
        only = false;
      }
    }
  }
  return { names, types: clause.phaseModifier === ts.SyntaxKind.TypeKeyword || only };
};

/** What a file imports, in the order it is written. */
export function importsIn(ts: TypeScript, path: string, text: string): Imported[] {
  const file = ts.createSourceFile(path, text, ts.ScriptTarget.ES2022, true);
  const found: Imported[] = [];
  const visit = (node: Compiler.Node): void => {
    if (ts.isImportDeclaration(node) && ts.isStringLiteral(node.moduleSpecifier)) {
      found.push({ module: node.moduleSpecifier.text, ...taken(node.importClause, ts), at: node.getStart(file) });
    } else if (ts.isExportDeclaration(node) && node.moduleSpecifier && ts.isStringLiteral(node.moduleSpecifier)) {
      const named = node.exportClause && ts.isNamedExports(node.exportClause) ? node.exportClause.elements : undefined;
      const names = named
        ? named.filter(one => !one.isTypeOnly).map(one => (one.propertyName ?? one.name).text)
        : ['*'];
      found.push({
        module: node.moduleSpecifier.text,
        names,
        types: node.isTypeOnly || (named !== undefined && !names.length),
        at: node.getStart(file),
      });
    } else if (ts.isCallExpression(node) && node.expression.kind === ts.SyntaxKind.ImportKeyword) {
      const [named] = node.arguments;
      if (named && ts.isStringLiteral(named)) {
        found.push({ module: named.text, names: ['*'], types: false, at: node.getStart(file) });
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(file);
  return found;
}

/** Where a place of a text is, as a line and a column from 1. */
export function lineAt(text: string, at: number): { line: number; column: number } {
  const before = text.slice(0, at);
  return { line: before.split('\n').length, column: at - before.lastIndexOf('\n') };
}
