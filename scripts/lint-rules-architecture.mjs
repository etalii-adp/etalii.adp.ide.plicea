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

/* The environment is read in one module, src/core/environment.ts, where what it says is checked as the program starts
   (ADP-RUNTIME-001). */
const ENVIRONMENT =
  'Ask environment() of src/core/environment.ts, the one module that reads the environment, or give it a name there.';
const environmentInOnePlace = {
  create: context => {
    const isProcess = node =>
      (node.type === 'Identifier' && node.name === 'process') ||
      (node.type === 'MemberExpression' && node.object.name === 'globalThis' && node.property.name === 'process');
    const namesEnv = pattern =>
      pattern.type === 'ObjectPattern' && pattern.properties.some(one => one.key?.name === 'env');
    return {
      MemberExpression(node) {
        const name = node.computed ? node.property.value : node.property.name;
        if (name === 'env' && isProcess(node.object)) {
          context.report({ node, message: ENVIRONMENT });
        }
      },
      VariableDeclarator(node) {
        if (node.init && isProcess(node.init) && namesEnv(node.id)) {
          context.report({ node, message: ENVIRONMENT });
        }
      },
      ImportSpecifier(node) {
        if (node.imported.name === 'env' && /^(?:node:)?process$/.test(node.parent.source.value)) {
          context.report({ node, message: ENVIRONMENT });
        }
      },
    };
  },
};

/* what a module acts on where it calls or changes it: the page, the window and the process */
const WORLD = new Set([
  'document',
  'window',
  'globalThis',
  'self',
  'process',
  'location',
  'history',
  'navigator',
  'localStorage',
  'sessionStorage',
]);
const WORLD_CALLED = new Set([
  'addEventListener',
  'removeEventListener',
  'setTimeout',
  'setInterval',
  'requestAnimationFrame',
  'queueMicrotask',
  'fetch',
  '$',
  '$$',
]);
const FUNCTIONS = new Set(['FunctionDeclaration', 'FunctionExpression', 'ArrowFunctionExpression', 'ClassBody']);
const ACTS = new Set([
  'ExpressionStatement',
  'IfStatement',
  'ForStatement',
  'ForOfStatement',
  'ForInStatement',
  'WhileStatement',
  'TryStatement',
  'BlockStatement',
]);
/* the name an expression starts from: document of document.body.classList.add, $ of $('#a').onclick */
function rootOf(node) {
  let at = node;
  for (;;) {
    if (at.type === 'MemberExpression') {
      at = at.object;
    } else if (at.type === 'CallExpression') {
      at = at.callee;
    } else if (at.type === 'ChainExpression' || at.type === 'TSNonNullExpression' || at.type === 'TSAsExpression') {
      at = at.expression;
    } else {
      return at.type === 'Identifier' ? at.name : undefined;
    }
  }
}
/* everything in a statement that runs with it, without what is in the functions it makes */
function* ranBy(node) {
  if (!node || typeof node.type !== 'string' || FUNCTIONS.has(node.type)) {
    return;
  }
  yield node;
  for (const [key, held] of Object.entries(node)) {
    if (key !== 'parent') {
      for (const one of Array.isArray(held) ? held : [held]) {
        yield* ranBy(one);
      }
    }
  }
}
/* A module that is imported does nothing to the page, the window or the process by that alone (ADP-DEPEND-006): it
   offers a function by a name, and the entry point calls it, in an order that can be read there. An entry point calls
   such a function too, start(), and nothing else at its top; the few files that are a program or stand for one are
   named in .oxlintrc.json. */
const noActOnImport = {
  create: context => ({
    Program(program) {
      /* what a constant at the top of the module holds of the page, as document.documentElement */
      const world = new Set(WORLD);
      const own = new Set();
      let exports = false;
      for (const node of program.body) {
        exports ||= node.type.startsWith('Export');
        const declared = node.type === 'ExportNamedDeclaration' ? node.declaration : node;
        if (declared?.type === 'FunctionDeclaration') {
          own.add(declared.id.name);
        }
        for (const { id, init } of declared?.type === 'VariableDeclaration' ? declared.declarations : []) {
          if (id.type === 'Identifier' && init?.type === 'MemberExpression' && world.has(rootOf(init))) {
            world.add(id.name);
          }
        }
      }
      const acts = node => {
        if (node.type === 'AssignmentExpression') {
          return (
            node.left.type === 'MemberExpression' &&
            (world.has(rootOf(node.left)) || WORLD_CALLED.has(rootOf(node.left)))
          );
        }
        if (node.type !== 'CallExpression') {
          return false;
        }
        const isNamed = node.callee.type === 'Identifier';
        return isNamed ? WORLD_CALLED.has(node.callee.name) : world.has(rootOf(node.callee));
      };
      for (const node of program.body.filter(one => ACTS.has(one.type))) {
        const found = [...ranBy(node)].find(acts);
        /* what others import and what it calls of its own as it is imported do not go together */
        const isStarted =
          exports &&
          node.type === 'ExpressionStatement' &&
          node.expression.type === 'CallExpression' &&
          own.has(node.expression.callee.name);
        if (found || isStarted) {
          context.report({
            node: found ?? node,
            message:
              'This runs as the module is imported. Put it in a function with a name, which the entry point calls (startPage, startShell, boot or start).',
          });
        }
      }
    },
  }),
};

export const architectureRules = {
  'environment-in-one-place': environmentInOnePlace,
  'no-act-on-import': noActOnImport,
  'listed-exports': listedExports,
  'no-shared-instance': noSharedInstance,
  'no-silent-catch': noSilentCatch,
};
