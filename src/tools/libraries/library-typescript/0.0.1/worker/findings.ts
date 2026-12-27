/* What the compiler says is wrong, as a person can use it: a package whose types are not there is said once, and
   neither what follows from it nor an import of a file that is there and is no code is said at all (etalii.adp spec 124,
   research R6 and R7). */
import type { CheckFound } from '../work';
import type { Compiler, TypeScript } from './compiler';
import { fromRoot, said, whole } from './places';

/* an import that leads nowhere, or to code whose types are not there: Cannot find module; … for side-effect import;
   Could not find a declaration file; This JSX tag requires the module path; Cannot find name … install type definitions
   for node */
const UNRESOLVED = new Set([2307, 2882, 7016, 2875, 2591, 2580, 2792]);
/* Cannot find type definition file for */
const TYPES = 2688;
/* names a package of types declares for every file, as process or describe: install type definitions for … */
const DECLARED = new Set([2580, 2581, 2582, 2583, 2591, 2592, 2593]);
/* something is implicitly of the type any */
const implicit = (code: number): boolean => code >= 7005 && code <= 7053;
/* Property … does not exist on type */
const MEMBER = 2339;
/* Cannot read file; File not found: what a tsconfig.json extends */
const EXTENDED = new Set([5083, 6053]);

/* the files an import leads to that are code; any other is another tool's to read */
const CODE = /(\.[cm]?[jt]sx?|\.json|\/[^./]+)$/;

/* the package a name of a module is of; nothing for a file, a place of the project's own or an address */
function packageOf(name: string): string | undefined {
  if (/^[./#~]|^[a-z]+:\/\//.test(name) || !name) {
    return undefined;
  }
  if (name.startsWith('node:')) {
    return '@types/node';
  }
  const parts = name.split('/');
  return name.startsWith('@') ? (parts.length > 1 ? parts.slice(0, 2).join('/') : undefined) : parts[0];
}

/** What is said of the faults of a folder's programs, gathered one program after the other. */
export class Findings {
  private readonly found: CheckFound[] = [];
  private readonly missing = new Set<string>();

  private readonly ts: TypeScript;
  /* whether something is at a whole path */
  private readonly there: (path: string) => boolean;

  constructor(ts: TypeScript, there: (path: string) => boolean) {
    this.ts = ts;
    this.there = there;
  }

  add(faults: readonly Compiler.Diagnostic[], program: Compiler.Program): void {
    /* the packages that are not there first, by the files that use them, since they explain others */
    const using = new Map<Compiler.SourceFile, Set<string>>();
    const explained = new Set<Compiler.Diagnostic>();
    let declares = false;
    for (const fault of faults) {
      const name = this.moduleOf(fault);
      if (name === undefined) {
        continue;
      }
      if (this.noCode(fault, name)) {
        explained.add(fault);
        continue;
      }
      const of = this.missingPackage(name, fault, program);
      if (!of) {
        continue;
      }
      explained.add(fault);
      this.missing.add(of);
      if (fault.code === TYPES) {
        declares = true;
      }
      if (fault.file) {
        const names = using.get(fault.file) ?? new Set();
        using.set(fault.file, names.add(name));
      }
    }
    for (const fault of faults) {
      if (!explained.has(fault) && !this.follows(fault, using, declares)) {
        this.found.push(this.findingOf(fault));
      }
    }
  }
  result(): { found: CheckFound[]; missing: string[] } {
    const missing = [...this.missing].sort((a, b) => (a < b ? -1 : 1));
    return {
      found: missing.length
        ? [
            {
              path: '',
              severity: 'warning',
              code: '',
              message: `The types of ${missing.join(', ')} were not found, so what uses ${missing.length > 1 ? 'them' : 'it'} is not checked. They come with the packages the folder's package.json names, once those are installed.`,
            },
            ...this.found,
          ]
        : this.found,
      missing,
    };
  }

  /* the module a fault says was not found, as it is named there */
  private moduleOf(fault: Compiler.Diagnostic): string | undefined {
    const text = this.ts.flattenDiagnosticMessageText(fault.messageText, '\n');
    if (fault.code === TYPES || EXTENDED.has(fault.code)) {
      return /'([^']+)'/.exec(text)?.[1];
    }
    if (!UNRESOLVED.has(fault.code)) {
      return undefined;
    }
    if (fault.code === 2875) {
      return /'([^']+)'/.exec(text)?.[1];
    }
    const node = this.nodeOf(fault);
    return node && this.ts.isStringLiteralLike(node) ? node.text : undefined;
  }
  private missingPackage(name: string, fault: Compiler.Diagnostic, program: Compiler.Program): string | undefined {
    const named = packageOf(name);
    /* what types asks for by one word is a package of types, or one of that name */
    const of = fault.code === TYPES && named === name && !name.startsWith('@') ? `@types/${name}` : named;
    if (of === undefined || this.aliased(name, program.getCompilerOptions())) {
      return undefined;
    }
    /* a module of Node by its bare name, as fs */
    if (fault.code === 2591 || fault.code === 2580) {
      return '@types/node';
    }
    if (fault.code === 7016) {
      return of;
    }
    /* a package that is there and has no such file is a fault of the import */
    const from = fault.file?.fileName ?? whole('tsconfig.json');
    for (let cut = from.lastIndexOf('/'); cut >= 0; cut = from.lastIndexOf('/', cut - 1)) {
      if (cut && this.there(`${from.slice(0, cut)}/node_modules/${of}`)) {
        return undefined;
      }
      if (!cut) {
        break;
      }
    }
    return of;
  }
  /* whether the options lead a name to a place of the project's own */
  private aliased(name: string, { paths }: Compiler.CompilerOptions): boolean {
    return Object.keys(paths ?? {}).some(pattern => {
      const [start = '', end] = pattern.split('*');
      return end === undefined ? name === pattern : pattern !== '*' && name.startsWith(start) && name.endsWith(end);
    });
  }
  /* an import of a file that is there and that is no code, as a style sheet or a picture */
  private noCode(fault: Compiler.Diagnostic, name: string): boolean {
    if (!fault.file || !UNRESOLVED.has(fault.code)) {
      return false;
    }
    const path = name.split(/[?#]/, 1)[0] ?? '';
    const folder = fault.file.fileName.slice(0, fault.file.fileName.lastIndexOf('/'));
    if (/^\.\.?\//.test(path)) {
      return !CODE.test(path) && this.there(whole(`${fromRoot(folder)}/${path}`));
    }
    if (packageOf(path) === undefined || !path.slice(path.lastIndexOf('/')).includes('.') || CODE.test(path)) {
      return false;
    }
    for (let at = folder; at; at = at.slice(0, at.lastIndexOf('/'))) {
      if (this.there(`${at}/node_modules/${path}`)) {
        return true;
      }
    }
    return false;
  }

  /* whether a fault only says that a type is not known, in a file that uses a package that is not there */
  private follows(
    fault: Compiler.Diagnostic,
    using: ReadonlyMap<Compiler.SourceFile, ReadonlySet<string>>,
    declares: boolean,
  ): boolean {
    const { ts } = this;
    const node = declares && fault.code === MEMBER ? this.nodeOf(fault) : undefined;
    if (
      declares &&
      (DECLARED.has(fault.code) ||
        (node && ts.isPropertyAccessExpression(node.parent) && ts.isMetaProperty(node.parent.expression)))
    ) {
      return true;
    }
    const names = fault.file && using.get(fault.file);
    if (!fault.file || !names) {
      return false;
    }
    return implicit(fault.code) || (fault.code === MEMBER && this.extendsMissing(fault, fault.file, names));
  }
  /* whether a member is missed in a class that extends something of such a package */
  private extendsMissing(fault: Compiler.Diagnostic, file: Compiler.SourceFile, names: ReadonlySet<string>): boolean {
    const { ts } = this;
    let node = this.nodeOf(fault);
    while (node && !ts.isClassLike(node)) {
      node = node.parent;
    }
    let base: Compiler.Node | undefined = node?.heritageClauses?.find(one => one.token === ts.SyntaxKind.ExtendsKeyword)
      ?.types[0]?.expression;
    while (base && !ts.isIdentifier(base)) {
      base = ts.isPropertyAccessExpression(base) || ts.isCallExpression(base) ? base.expression : undefined;
    }
    const name = base?.text;
    return (
      name !== undefined &&
      file.statements.some(
        one =>
          ts.isImportDeclaration(one) &&
          ts.isStringLiteral(one.moduleSpecifier) &&
          names.has(one.moduleSpecifier.text) &&
          new RegExp(`(^|[^\\w$])${name.replaceAll('$', '\\$')}($|[^\\w$])`).test(
            one.importClause?.getText(file) ?? '',
          ),
      )
    );
  }

  /* the innermost part of the syntax a fault is said of */
  private nodeOf(fault: Compiler.Diagnostic): Compiler.Node | undefined {
    const { file, start } = fault;
    if (!file || start === undefined) {
      return undefined;
    }
    const inner = (node: Compiler.Node): Compiler.Node =>
      this.ts.forEachChild(node, child =>
        child.getStart(file) <= start && start < child.end ? inner(child) : undefined,
      ) ?? node;
    return inner(file);
  }
  private findingOf(fault: Compiler.Diagnostic): CheckFound {
    const { ts } = this;
    const message = said(ts.flattenDiagnosticMessageText(fault.messageText, '\n'))
      .split('\n')
      .map(line => line.trim())
      .join(' ');
    const { file, start = 0 } = fault;
    const place = file && ts.getLineAndCharacterOfPosition(file, start);
    return {
      path: file?.fileName.startsWith('/~1/') ? fromRoot(file.fileName) : '',
      ...(place && file.fileName.startsWith('/~1/') ? { line: place.line + 1, column: place.character + 1 } : {}),
      severity: fault.category === ts.DiagnosticCategory.Warning ? 'warning' : 'error',
      code: `TS${fault.code}`,
      message,
    };
  }
}
