/* Reads the functions and classes of a module, step by step. */
import { type Node, must, node, nodes, text } from './module-shared';
import type {
  Arg,
  Arm,
  Expr,
  Field,
  Fn,
  Step,
  TypeSeen,
} from '../../../../../libraries/library-dependencies/0.0.1/public';
import { ModuleTypes } from './module-types';

/** Reads the functions and classes of a module, step by step. */
export abstract class ModuleSteps extends ModuleTypes {
  protected fn(of: Node, name: string): Fn {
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
  protected class(of: Node, name: string): TypeSeen {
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
  /* ---- steps ---- */

  protected steps(of: readonly Node[]): Step[] {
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
  protected does(of: Node): Step[] {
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
  /* ---- expressions ---- */

  protected args(of: Node): Arg[] {
    return nodes(of, 'arguments').map(one =>
      one.type === 'SpreadElement'
        ? { value: this.expr(must(one, 'argument')), spread: true }
        : { value: this.expr(one) },
    );
  }
}
