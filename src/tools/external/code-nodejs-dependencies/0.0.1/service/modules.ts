/* The TypeScript and JavaScript of a program as library-dependencies follows it (its program.ts): what Babel's parser
   makes of each file, in that form. A file with a mistake in it is read as far as the parser gets, and left out where it
   gets nowhere. */
import { present } from '../../../../../core/platform/present';
import { parse, type ParserOptions } from '@babel/parser';
import type {
  Arg,
  Arm,
  Expr,
  Field,
  Fn,
  Import,
  Module,
  Param,
  Part,
  Step,
  TypeSaid,
  TypeSeen,
} from '../../../../libraries/library-dependencies/0.0.1/public';

/* a node of the tree of the parser, as this reads it: by its type */
export interface Node {
  readonly type: string;
  readonly start?: number | null;
  readonly end?: number | null;
  readonly loc?: { readonly start: { readonly line: number } } | null;
  readonly [key: string]: unknown;
}
const isNode = (value: unknown): value is Node =>
  typeof value === 'object' && value !== null && typeof (value as { type?: unknown }).type === 'string';
const node = (of: Node, key: string): Node | undefined => {
  const value = of[key];
  return isNode(value) ? value : undefined;
};
/* a part the parser gives every such node */
const must = (of: Node, key: string): Node => present(node(of, key), `The ${key} of ${of.type}`);
const nodes = (of: Node, key: string): Node[] => {
  const value = of[key];
  return Array.isArray(value) ? value.filter(isNode) : [];
};
const text = (of: Node | undefined, key: string): string | undefined => {
  const value = of?.[key];
  return typeof value === 'string' ? value : undefined;
};

/* what a type is that no object of the program answers for */
const VALUES = new Set(
  'TSStringKeyword TSNumberKeyword TSBooleanKeyword TSBigIntKeyword TSSymbolKeyword TSNullKeyword TSUndefinedKeyword TSVoidKeyword TSNeverKeyword TSLiteralType TSFunctionType TSConstructorType TSTypeLiteral TSTemplateLiteralType TSUnionType TSTupleType'.split(
    ' ',
  ),
);
const PLAIN = new Set(
  'Date URL RegExp Map Set WeakMap Record Buffer Uint8Array Error Function String Number Boolean'.split(' '),
);
const LISTS = new Set(['Array', 'ReadonlyArray', 'Set', 'ReadonlySet', 'Iterable']);
/* what a type is that says another one */
const AROUND = new Set(['Promise', 'Readonly', 'Partial', 'Required', 'NonNullable', 'Awaited']);
const NOTHING = new Set(['TSUndefinedKeyword', 'TSNullKeyword', 'TSVoidKeyword']);

/** One file, read into the form that is followed. */
export class Reader {
  private readonly types: TypeSeen[] = [];
  private readonly functions: Fn[] = [];
  private readonly imports: Import[] = [];
  private readonly all: string[] = [];
  private unnamed = 0;
  private readonly id: string;
  private readonly file: string;
  private readonly source: string;
  /* the module a path leads to, seen from this file */
  private readonly leads: (from: string) => string | undefined;

  constructor(id: string, file: string, source: string, leads: (from: string) => string | undefined) {
    this.id = id;
    this.file = file;
    this.source = source;
    this.leads = leads;
  }

  read(): Module {
    const plugins: ParserOptions['plugins'] = ['decorators-legacy', 'decoratorAutoAccessors'];
    if (/\.[cm]?tsx?$/.test(this.file)) {
      plugins.push('typescript');
    }
    if (/\.(tsx|[cm]?jsx?)$/.test(this.file)) {
      plugins.push('jsx');
    }
    const { program } = parse(this.source, {
      sourceType: 'unambiguous',
      errorRecovery: true,
      allowReturnOutsideFunction: true,
      plugins,
    });
    const body = this.steps(program.body as unknown as Node[]);
    return {
      id: this.id,
      file: this.file,
      imports: this.imports,
      all: this.all,
      types: this.types,
      functions: this.functions,
      body,
    };
  }

  /* ---- small things ---- */

  private code(of: Node): string {
    const said = this.source.slice(of.start ?? 0, of.end ?? 0);
    const line = said.split(/\s+/).join(' ');
    return line.length > 160 ? `${line.slice(0, 159)}…` : line;
  }
  private at(of: Node): { readonly line: number } {
    return { line: of.loc?.start.line ?? 0 };
  }
  private said(of: Node): { readonly code: string; readonly line: number } {
    return { code: this.code(of), ...this.at(of) };
  }
  private nameOf(of: Node | undefined): string | undefined {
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

  private typeOf(of: Node | undefined): TypeSaid | undefined {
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
  private marks(of: Node): Expr[] {
    return nodes(of, 'decorators').flatMap(one => {
      const said = node(one, 'expression');
      return said ? [this.expr(said)] : [];
    });
  }
  private param(of: Node, at: number): Param {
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
  private parts(of: Node): Part[] {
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
  private fn(of: Node, name: string): Fn {
    const body = node(of, 'body');
    const gives = this.typeOf(node(of, 'returnType'));
    const marks = this.marks(of);
    return {
      name,
      params: nodes(of, 'params').map((one, at) => this.param(one, at)),
      body: !body
        ? []
        : body.type === 'BlockStatement'
          ? this.steps(nodes(body, 'body'))
          : [{ is: 'return', of: this.expr(body), ...this.at(body) }],
      ...(gives ? { gives } : {}),
      ...(marks.length ? { marks } : {}),
      ...(of.static ? { shared: true } : {}),
      ...(of.kind === 'get' ? { read: true } : {}),
      ...this.at(of),
    };
  }
  /* what a class is a kind of, and what it says it does */
  private bases(of: Node): string[] {
    const own = [node(of, 'superClass')];
    const more = [...nodes(of, 'implements'), ...nodes(of, 'extends')].map(
      one => node(one, 'expression') ?? node(one, 'id') ?? one,
    );
    return [...own, ...more].flatMap(one => this.nameOf(one) ?? []);
  }
  private class(of: Node, name: string): TypeSeen {
    const fields: Field[] = [];
    const functions: Fn[] = [];
    let makes: Fn | undefined;
    const body = node(of, 'body');
    for (const one of body ? nodes(body, 'body') : []) {
      const key = this.nameOf(node(one, 'key')) ?? '…';
      if (/^(Class(Private)?Method|TSDeclareMethod)$/.test(one.type)) {
        const fn = this.fn(one, key);
        if (one.kind !== 'constructor') {
          functions.push(fn);
        } else if (one.type !== 'TSDeclareMethod') {
          makes = fn;
        }
      } else if (/^Class(Private|Accessor)?Property$/.test(one.type)) {
        const value = node(one, 'value');
        const type = this.typeOf(node(one, 'typeAnnotation'));
        const marks = this.marks(one);
        fields.push({
          name: key,
          ...(type ? { type: one.optional ? { ...type, optional: true } : type } : {}),
          ...(value ? { first: this.expr(value) } : {}),
          ...(one.static ? { shared: true } : {}),
          ...(marks.length ? { marks } : {}),
          ...this.at(one),
        });
      }
    }
    const bases = this.bases(of);
    const marks = this.marks(of);
    const works = functions.length > 0 || fields.some(one => one.first?.is === 'function');
    return {
      name,
      form: of.abstract ? 'abstract' : 'class',
      bases,
      fields,
      ...(makes ? { makes } : {}),
      functions,
      ...((works || marks.length || bases.length) && !bases.some(one => one.endsWith('Error')) ? {} : { data: true }),
      ...(marks.length ? { marks } : {}),
      ...this.at(of),
    };
  }
  /* an interface, or a type that is written as one */
  private interface(of: Node, name: string, members: readonly Node[]): TypeSeen {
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

  /* ---- steps ---- */

  private steps(of: readonly Node[]): Step[] {
    /* a function is there before the first step is taken, wherever it is written */
    const says = (one: Node): boolean =>
      one.type === 'FunctionDeclaration' || node(one, 'declaration')?.type === 'FunctionDeclaration';
    return [...of.filter(says), ...of.filter(one => !says(one))].flatMap(one => this.step(one));
  }
  /* what a statement that is one or several does, as what one way of a choice gives */
  private block(of: Node | readonly Node[] | undefined): Expr {
    const all = of === undefined ? [] : Array.isArray(of) ? (of as Node[]) : [of as Node];
    return {
      is: 'block',
      body: this.steps(all.flatMap(one => (one.type === 'BlockStatement' ? nodes(one, 'body') : [one]))),
    };
  }
  private step(of: Node): Step[] {
    const at = this.at(of);
    switch (of.type) {
      case 'ImportDeclaration':
        this.import(of);
        return [];
      case 'ExportNamedDeclaration': {
        this.reexport(of);
        const declared = node(of, 'declaration');
        return declared ? this.step(declared) : [];
      }
      case 'ExportAllDeclaration': {
        const from = this.leads(text(node(of, 'source'), 'value') ?? '');
        if (from !== undefined) {
          this.all.push(from);
        }
        return [];
      }
      case 'ExportDefaultDeclaration': {
        const declared = node(of, 'declaration');
        const name = declared && this.nameOf(node(declared, 'id'));
        if (!declared) {
          return [];
        }
        const value: Expr = name === undefined ? this.expr(declared) : { is: 'name', name };
        return [...(name === undefined ? [] : this.step(declared)), { is: 'let', name: 'default', to: value, ...at }];
      }
      case 'ClassDeclaration':
        this.types.push(this.class(of, this.nameOf(node(of, 'id')) ?? 'Unnamed'));
        return [];
      case 'TSInterfaceDeclaration': {
        const body = node(of, 'body');
        this.types.push(this.interface(of, this.nameOf(node(of, 'id')) ?? '', body ? nodes(body, 'body') : []));
        return [];
      }
      case 'TSTypeAliasDeclaration': {
        const said = node(of, 'typeAnnotation');
        const name = this.nameOf(node(of, 'id')) ?? '';
        this.types.push(
          said?.type === 'TSTypeLiteral'
            ? this.interface(of, name, nodes(said, 'members'))
            : { name, form: 'data', bases: [], fields: [], functions: [], data: true, ...at },
        );
        return [];
      }
      case 'TSEnumDeclaration':
        this.types.push({
          name: this.nameOf(node(of, 'id')) ?? '',
          form: 'enum',
          bases: [],
          fields: [],
          functions: [],
          data: true,
          ...at,
        });
        return [];
      case 'FunctionDeclaration': {
        const name = this.nameOf(node(of, 'id'));
        const fn = name === undefined ? undefined : this.fn(of, name);
        return fn ? [{ is: 'let', name: fn.name, to: { is: 'function', of: fn }, ...at }] : [];
      }
      case 'VariableDeclaration':
        return nodes(of, 'declarations').flatMap((one): Step[] => {
          const id = node(one, 'id');
          const first = node(one, 'init');
          const parts = id ? this.parts(id) : [];
          if (parts.length && first) {
            return [{ is: 'parts', names: parts, to: this.expr(first), ...this.at(one) }];
          }
          const type = id && this.typeOf(node(id, 'typeAnnotation'));
          const name = this.nameOf(id);
          return name === undefined
            ? first
              ? [{ is: 'do', of: this.expr(first), ...this.at(one) }]
              : []
            : [
                {
                  is: 'let',
                  name,
                  ...(type ? { type } : {}),
                  ...(first ? { to: this.expr(first) } : {}),
                  ...this.at(one),
                },
              ];
        });
      case 'ExpressionStatement':
        return this.does(must(of, 'expression'));
      case 'BlockStatement':
        return [{ is: 'do', of: this.block(of), ...at }];
      case 'LabeledStatement':
        return this.step(must(of, 'body'));
      case 'IfStatement': {
        const other = node(of, 'alternate');
        const arms: Arm[] = [
          { when: this.expr(must(of, 'test')), gives: this.block(node(of, 'consequent')) },
          ...(other ? [{ gives: this.block(other) }] : []),
        ];
        return [{ is: 'do', of: { is: 'choose', arms, ...at }, ...at }];
      }
      case 'SwitchStatement':
        return [{ is: 'do', of: this.switch(of), ...at }];
      case 'ReturnStatement': {
        const value = node(of, 'argument');
        return [{ is: 'return', ...(value ? { of: this.expr(value) } : {}), ...at }];
      }
      case 'ThrowStatement':
        return [{ is: 'fail', of: this.expr(must(of, 'argument')), ...at }];
      case 'BreakStatement':
      case 'ContinueStatement':
        return [{ is: 'leave', ...at }];
      case 'ForOfStatement':
      case 'ForInStatement': {
        const left = must(of, 'left');
        const [declared] = nodes(left, 'declarations');
        const id = declared ? must(declared, 'id') : left;
        const name = this.nameOf(id);
        return [
          {
            is: 'loop',
            names: name === undefined ? this.parts(id).map(one => one.name) : [name],
            over: this.expr(must(of, 'right')),
            body: this.steps([must(of, 'body')]),
            ...at,
          },
        ];
      }
      case 'ForStatement': {
        const first = node(of, 'init');
        const before = first ? (first.type === 'VariableDeclaration' ? this.step(first) : this.does(first)) : [];
        return [...before, { is: 'loop', names: [], body: this.steps([must(of, 'body')]), ...at }];
      }
      case 'WhileStatement':
      case 'DoWhileStatement':
        return [{ is: 'loop', names: [], body: this.steps([must(of, 'body')]), ...at }];
      case 'TryStatement': {
        const handler = node(of, 'handler');
        const caught = handler && node(handler, 'body');
        const after = node(of, 'finalizer');
        return [
          {
            is: 'try',
            body: this.steps(nodes(must(of, 'block'), 'body')),
            else: caught ? this.steps(nodes(caught, 'body')) : [{ is: 'fail' }],
            after: after ? this.steps(nodes(after, 'body')) : [],
            ...at,
          },
        ];
      }
      default:
        return [];
    }
  }
  private does(of: Node): Step[] {
    const at = this.at(of);
    if (of.type === 'AssignmentExpression') {
      const target = must(of, 'left');
      const right = this.expr(must(of, 'right'));
      const parts = this.parts(target);
      if (parts.length) {
        return [{ is: 'parts', names: parts, to: right, ...at }];
      }
      const said = this.expr(target);
      const to: Expr = ['??=', '||='].includes(text(of, 'operator') ?? '')
        ? { is: 'or', left: said, right, ...this.said(of) }
        : right;
      return [{ is: 'set', target: said, to, ...at }];
    }
    /* the program ends */
    if (of.type === 'CallExpression' && this.nameOf(node(of, 'callee')) === 'process.exit') {
      return [{ is: 'fail', ...at }];
    }
    return [{ is: 'do', of: this.expr(of), ...at }];
  }
  /* a case that does nothing of its own does what the next one does */
  private switch(of: Node): Expr {
    const arms: Arm[] = [];
    let values: Expr[] = [];
    let any = false;
    const cases = nodes(of, 'cases');
    cases.forEach((one, index) => {
      const test = node(one, 'test');
      const body = nodes(one, 'consequent');
      any ||= !test;
      values = test ? [...values, this.expr(test)] : values;
      if (body.length || index === cases.length - 1) {
        const does = body.filter(each => each.type !== 'BreakStatement');
        arms.push({ ...(any ? {} : { values }), gives: this.block(does) });
        values = [];
        any = false;
      }
    });
    /* what is done in every other case comes last, wherever it is written */
    const sorted = [...arms.filter(one => one.values), ...arms.filter(one => !one.values)];
    return { is: 'choose', on: this.expr(must(of, 'discriminant')), arms: sorted, ...this.said(of) };
  }
  private import(of: Node): void {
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
  private reexport(of: Node): void {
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

  /* ---- expressions ---- */

  private args(of: Node): Arg[] {
    return nodes(of, 'arguments').map(one =>
      one.type === 'SpreadElement'
        ? { value: this.expr(must(one, 'argument')), spread: true }
        : { value: this.expr(one) },
    );
  }
  private entries(of: Node): Arg[] {
    return nodes(of, 'properties').flatMap((one): Arg[] => {
      if (one.type === 'SpreadElement') {
        return [{ value: this.expr(must(one, 'argument')), spread: true }];
      }
      const name = one.computed ? undefined : this.nameOf(node(one, 'key'));
      const value = one.type === 'ObjectMethod' ? undefined : node(one, 'value');
      return name === undefined
        ? []
        : [{ name, value: value ? this.expr(value) : { is: 'function', of: this.fn(one, name) } }];
    });
  }
  private expr(of: Node): Expr {
    const said = this.said(of);
    const inner = (key: string): Expr => {
      const held = node(of, key);
      return held ? this.expr(held) : { is: 'known', value: 'null' };
    };
    switch (of.type) {
      case 'StringLiteral':
        return { is: 'text', value: text(of, 'value') ?? '', ...said };
      case 'TemplateLiteral': {
        const parts = nodes(of, 'expressions');
        const [only] = nodes(of, 'quasis');
        const { cooked } = (only?.value ?? {}) as { cooked?: string };
        return parts.length
          ? { is: 'other', parts: parts.map(one => this.expr(one)), ...said }
          : { is: 'text', value: cooked ?? '', ...said };
      }
      case 'NumericLiteral':
      case 'BigIntLiteral':
      case 'BooleanLiteral':
        return { is: 'known', value: String(of.value), ...said };
      case 'NullLiteral':
        return { is: 'known', value: 'null', ...said };
      case 'Identifier':
        return of.name === 'undefined'
          ? { is: 'known', value: 'null', ...said }
          : { is: 'name', name: text(of, 'name') ?? '', ...said };
      case 'Super':
        return { is: 'name', name: 'super', ...said };
      case 'ThisExpression':
        return { is: 'self', ...said };
      case 'ParenthesizedExpression':
      case 'TSAsExpression':
      case 'TSSatisfiesExpression':
      case 'TSNonNullExpression':
      case 'TSTypeAssertion':
      case 'TSInstantiationExpression':
        return inner('expression');
      case 'AwaitExpression':
        return inner('argument');
      case 'MemberExpression':
      case 'OptionalMemberExpression': {
        const property = must(of, 'property');
        return of.computed
          ? { is: 'item', of: inner('object'), at: this.expr(property), ...said }
          : { is: 'member', of: inner('object'), name: this.nameOf(property) ?? '…', ...said };
      }
      case 'CallExpression':
      case 'OptionalCallExpression':
      case 'NewExpression':
        return { is: 'call', of: inner('callee'), args: this.args(of), ...said };
      case 'ArrayExpression':
        return {
          is: 'list',
          items: nodes(of, 'elements').map(one =>
            one.type === 'SpreadElement' ? this.expr(must(one, 'argument')) : this.expr(one),
          ),
          ...said,
        };
      case 'ObjectExpression':
        return { is: 'object', entries: this.entries(of), ...said };
      case 'ArrowFunctionExpression':
      case 'FunctionExpression':
        return { is: 'function', of: this.fn(of, this.nameOf(node(of, 'id')) ?? 'function'), ...said };
      case 'ClassExpression': {
        const name = this.nameOf(node(of, 'id')) ?? `Unnamed${++this.unnamed}`;
        this.types.push(this.class(of, name));
        return { is: 'name', name, ...said };
      }
      case 'ConditionalExpression':
        return {
          is: 'choose',
          arms: [{ when: inner('test'), gives: inner('consequent') }, { gives: inner('alternate') }],
          ...said,
        };
      case 'LogicalExpression':
        return { is: of.operator === '&&' ? 'and' : 'or', left: inner('left'), right: inner('right'), ...said };
      case 'UnaryExpression':
        return of.operator === '!'
          ? { is: 'not', of: inner('argument'), ...said }
          : { is: 'other', parts: [inner('argument')], ...said };
      case 'BinaryExpression': {
        const same: Expr = { is: 'same', left: inner('left'), right: inner('right'), ...said };
        switch (of.operator) {
          case '===':
          case '==':
            return same;
          case '!==':
          case '!=':
            return { is: 'not', of: same, ...said };
          default:
            return { is: 'other', parts: [inner('left'), inner('right')], ...said };
        }
      }
      case 'AssignmentExpression':
        return { is: 'block', body: [...this.does(of), { is: 'give', of: inner('left') }], ...said };
      case 'SequenceExpression':
        return { is: 'other', parts: nodes(of, 'expressions').map(one => this.expr(one)), ...said };
      default:
        return { is: 'other', parts: [], ...said };
    }
  }
}
