/* The TypeScript and JavaScript of a program as library-dependencies follows it (its program.ts): what Babel's parser
   makes of each file, in that form. A file with a mistake in it is read as far as the parser gets, and left out where it
   gets nowhere. */
import { parse, type ParserOptions } from '@babel/parser';
import type { Arg, Expr, Module } from '../../../../libraries/library-dependencies/0.0.1/public';
import { ModuleSteps } from './modules/module-steps';
import { type Node, text, node, nodes, must } from './modules/module-shared';
export { type Node } from './modules/module-shared';

/** One file, read into the form that is followed. */
export class Reader extends ModuleSteps {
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
    const body = this.steps(program.body as Node[]);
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
  protected override expr(of: Node): Expr {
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
