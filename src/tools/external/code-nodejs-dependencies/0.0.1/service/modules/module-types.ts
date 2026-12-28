/* Reads the types, imports and names of a module. */
import type {
  Expr,
  Field,
  Fn,
  Import,
  Param,
  Part,
  TypeSaid,
  TypeSeen,
} from '../../../../../libraries/library-dependencies/0.0.1/public';
import { AROUND, LISTS, NOTHING, type Node, PLAIN, VALUES, isNode, must, node, nodes, text } from './module-shared';

/** Reads the types, imports and names of a module. */
export abstract class ModuleTypes {
  protected abstract expr(of: Node): Expr;
  protected readonly types: TypeSeen[] = [];
  protected readonly functions: Fn[] = [];
  protected readonly imports: Import[] = [];
  protected readonly all: string[] = [];
  protected unnamed = 0;
  protected readonly id: string;
  protected readonly file: string;
  protected readonly source: string;
  /* the module a path leads to, seen from this file */
  protected readonly leads: (from: string) => string | undefined;
  constructor(id: string, file: string, source: string, leads: (from: string) => string | undefined) {
    this.id = id;
    this.file = file;
    this.source = source;
    this.leads = leads;
  }
  /* ---- small things ---- */

  private code(of: Node): string {
    const said = this.source.slice(of.start ?? 0, of.end ?? 0);
    const line = said.split(/\s+/).join(' ');
    return line.length > 160 ? `${line.slice(0, 159)}…` : line;
  }
  protected at(of: Node): { readonly line: number } {
    return { line: of.loc?.start.line ?? 0 };
  }
  protected said(of: Node): { readonly code: string; readonly line: number } {
    return { code: this.code(of), ...this.at(of) };
  }
  protected nameOf(of: Node | undefined): string | undefined {
    if (!of) {
      return undefined;
    }
    switch (of.type) {
      case 'Identifier':
        return text(of, 'name');
      case 'PrivateName':
        return `#${this.nameOf(node(of, 'id'))}`;
      case 'StringLiteral':
        return text(of, 'value');
      case 'NumericLiteral':
        return String(of.value);
      case 'TSQualifiedName':
        return `${this.nameOf(node(of, 'left'))}.${this.nameOf(node(of, 'right'))}`;
      case 'MemberExpression':
        return `${this.nameOf(node(of, 'object'))}.${this.nameOf(node(of, 'property'))}`;
      default:
        return undefined;
    }
  }
  /* ---- types ---- */

  protected typeOf(of: Node | undefined): TypeSaid | undefined {
    if (!of) {
      return undefined;
    }
    const code = this.code(of);
    switch (of.type) {
      case 'TSTypeAnnotation':
      case 'TSParenthesizedType':
      case 'TSOptionalType':
      case 'TSRestType':
        return this.typeOf(node(of, 'typeAnnotation'));
      case 'TSTypeOperator': {
        const within = this.typeOf(node(of, 'typeAnnotation'));
        return text(of, 'operator') === 'readonly' ? within : { text: code, value: true };
      }
      case 'TSArrayType':
        return { ...(this.typeOf(node(of, 'elementType')) ?? { text: code }), many: true };
      case 'TSUnionType': {
        const each = nodes(of, 'types').filter(one => !NOTHING.has(one.type));
        const optional = each.length < nodes(of, 'types').length;
        const one = each.length === 1 ? this.typeOf(each[0]) : { text: code, value: true };
        return one && { ...one, ...(optional ? { optional } : {}) };
      }
      case 'TSTypeReference': {
        const name = this.nameOf(node(of, 'typeName')) ?? code;
        const inner = node(of, 'typeParameters') ?? node(of, 'typeArguments');
        const [first] = inner ? nodes(inner, 'params') : [];
        if (first && LISTS.has(name)) {
          return { ...(this.typeOf(first) ?? { text: code }), many: true };
        }
        if (first && AROUND.has(name)) {
          return this.typeOf(first);
        }
        return { text: code, name, ...(PLAIN.has(name) ? { value: true } : {}) };
      }
      default:
        return { text: code, ...(VALUES.has(of.type) ? { value: true } : {}) };
    }
  }
  protected marks(of: Node): Expr[] {
    return nodes(of, 'decorators').flatMap(one => {
      const said = node(one, 'expression');
      return said ? [this.expr(said)] : [];
    });
  }
  protected param(of: Node, at: number): Param {
    if (of.type === 'TSParameterProperty') {
      const inner = this.param(must(of, 'parameter'), at);
      const marks = [...this.marks(of), ...(inner.marks ?? [])];
      return { ...inner, kept: true, ...(marks.length ? { marks } : {}) };
    }
    if (of.type === 'AssignmentPattern') {
      const right = node(of, 'right');
      const inner = this.param(must(of, 'left'), at);
      return { ...inner, ...(right ? { first: this.expr(right) } : {}) };
    }
    if (of.type === 'RestElement') {
      const inner = this.param(must(of, 'argument'), at);
      const type = this.typeOf(node(of, 'typeAnnotation')) ?? inner.type;
      return { ...inner, ...(type ? { type } : {}), rest: true };
    }
    const type = this.typeOf(node(of, 'typeAnnotation'));
    const marks = this.marks(of);
    const parts = this.parts(of);
    return {
      name: this.nameOf(of) ?? `argument ${at + 1}`,
      ...(type ? { type: of.optional ? { ...type, optional: true } : type } : {}),
      ...(parts.length ? { parts } : {}),
      ...(marks.length ? { marks } : {}),
      ...this.at(of),
    };
  }
  /* the names a pattern keeps the parts of something under */
  protected parts(of: Node): Part[] {
    if (of.type === 'ObjectPattern') {
      return nodes(of, 'properties').flatMap((one): Part[] => {
        const value = one.type === 'ObjectProperty' ? node(one, 'value') : undefined;
        const kept = value?.type === 'AssignmentPattern' ? node(value, 'left') : value;
        const key = this.nameOf(node(one, 'key'));
        const name = this.nameOf(kept);
        return key !== undefined && name !== undefined ? [{ name, key }] : [];
      });
    }
    if (of.type === 'ArrayPattern' && Array.isArray(of.elements)) {
      return of.elements.flatMap((one: unknown, key): Part[] => {
        const name = isNode(one) ? this.nameOf(one) : undefined;
        return name === undefined ? [] : [{ name, key }];
      });
    }
    return [];
  }
  /* what a class is a kind of, and what it says it does */
  protected bases(of: Node): string[] {
    const own = [node(of, 'superClass')];
    const more = [...nodes(of, 'implements'), ...nodes(of, 'extends')].map(
      one => node(one, 'expression') ?? node(one, 'id') ?? one,
    );
    return [...own, ...more].flatMap(one => this.nameOf(one) ?? []);
  }
  /* an interface, or a type that is written as one */
  protected interface(of: Node, name: string, members: readonly Node[]): TypeSeen {
    const fields: Field[] = [];
    const functions: Fn[] = [];
    for (const one of members) {
      const key = this.nameOf(node(one, 'key')) ?? '…';
      const type = node(one, 'typeAnnotation');
      const asked = type && node(type, 'typeAnnotation')?.type === 'TSFunctionType';
      if (one.type === 'TSMethodSignature' || (one.type === 'TSPropertySignature' && asked)) {
        functions.push({ name: key, params: [], body: [], ...this.at(one) });
      } else if (one.type === 'TSPropertySignature') {
        const said = this.typeOf(type);
        fields.push({
          name: key,
          ...(said ? { type: one.optional ? { ...said, optional: true } : said } : {}),
          ...this.at(one),
        });
      }
    }
    const bases = this.bases(of);
    return {
      name,
      form: 'interface',
      bases,
      fields,
      functions,
      ...(functions.length || bases.length ? {} : { data: true }),
      ...this.at(of),
    };
  }
  protected import(of: Node): void {
    const from = text(node(of, 'source'), 'value') ?? '';
    const module = this.leads(from);
    for (const one of nodes(of, 'specifiers')) {
      const typed = of.importKind === 'type' || one.importKind === 'type';
      const at = { from, ...(module === undefined ? {} : { module }), ...(typed ? { typed } : {}) };
      const name = this.nameOf(node(one, 'local')) ?? '';
      if (one.type === 'ImportNamespaceSpecifier') {
        this.imports.push({ name, ...at });
      } else {
        const what = one.type === 'ImportDefaultSpecifier' ? 'default' : this.nameOf(node(one, 'imported'));
        this.imports.push({ name, ...at, what: what ?? name });
      }
    }
  }
  protected reexport(of: Node): void {
    const from = text(node(of, 'source'), 'value');
    for (const one of nodes(of, 'specifiers')) {
      const name = this.nameOf(node(one, 'exported')) ?? '';
      const what = this.nameOf(node(one, 'local'));
      if (from !== undefined) {
        const module = this.leads(from);
        const at = { from, ...(module === undefined ? {} : { module }) };
        this.imports.push({ name, ...at, ...(one.type === 'ExportSpecifier' && what !== undefined ? { what } : {}) });
      } else if (what !== undefined && what !== name) {
        /* another name for one of its own */
        this.imports.push({ name, from: '', module: this.id, what });
      }
    }
  }
}
