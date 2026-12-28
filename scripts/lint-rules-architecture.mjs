/* The lint rules of our own that hold what the architecture principles ask (docs/typescript-architecture-principles.md
   in etalii.adp) of one file. What they ask of the files together is held by scripts/checks.mjs. */

/* whether an expression is nothing: undefined, null or void 0 */
const isNothing = node =>
  (node.type === 'Identifier' && node.name === 'undefined') ||
  (node.type === 'Literal' && node.value === null && !node.regex) ||
  (node.type === 'UnaryExpression' && node.operator === 'void' && node.argument.type === 'Literal');
const isFunction = node => node?.type === 'ArrowFunctionExpression' || node?.type === 'FunctionExpression';
const hasEmptyBody = node => (node.body.type === 'BlockStatement' ? node.body.body.length === 0 : isNothing(node.body));

/* An error that should stop nothing is let go by name, so that it is still written down at the lowest level
   (ADP-RUNTIME-006). */
const LET_GO =
  "Let the error go by name, with ignored('<where>') of src/core/log.ts, so that it is still written down.";
const noSilentCatch = {
  create: context => ({
    CatchClause(node) {
      if (node.body.body.length === 0) {
        context.report({ node, message: LET_GO });
      }
    },
    CallExpression(node) {
      const [handler] = node.arguments;
      const isCatch = node.callee.type === 'MemberExpression' && node.callee.property.name === 'catch';
      if (isCatch && isFunction(handler) && hasEmptyBody(handler)) {
        context.report({ node: handler, message: LET_GO });
      }
    },
  }),
};

/* the collections a module could hand out to be changed by whoever imports them */
const COLLECTIONS = new Set(['Map', 'Set', 'WeakMap', 'WeakSet', 'Array']);
/* An instance that others import to change is a hidden way between modules (ADP-DEPEND-005). A list or a table that is
   never changed is exported as what it is, a ReadonlyMap, a ReadonlySet or a readonly array. */
const noSharedInstance = {
  create: context => ({
    ExportNamedDeclaration(node) {
      if (node.declaration?.type !== 'VariableDeclaration') {
        return;
      }
      for (const { id, init } of node.declaration.declarations) {
        const type = id.typeAnnotation?.typeAnnotation;
        const isLet = node.declaration.kind !== 'const';
        const isMade = init?.type === 'NewExpression' && COLLECTIONS.has(init.callee.name);
        const isReadonly =
          (type?.type === 'TSTypeReference' && !!type.typeName.name?.startsWith('Readonly')) ||
          (type?.type === 'TSTypeOperator' && type.operator === 'readonly');
        if (isLet || (isMade && !isReadonly)) {
          context.report({
            node: id,
            message: `${id.name} can be changed by every module that imports it. Export functions that read and change it, or give it a readonly type.`,
          });
        }
      }
    },
  }),
};

/* What a module offers is what it says by name: a star hands on whatever the other module has, or gets later
   (ADP-BOUNDARY-004). */
const listedExports = {
  create: context => ({
    ExportAllDeclaration(node) {
      context.report({ node, message: 'Name what this module offers of the other: export { a, type B } from it.' });
    },
  }),
};

export const architectureRules = {
  'listed-exports': listedExports,
  'no-shared-instance': noSharedInstance,
  'no-silent-catch': noSilentCatch,
};
