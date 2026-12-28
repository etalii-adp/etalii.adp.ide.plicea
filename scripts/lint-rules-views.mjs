/* The lint rules of our own that hold what the architecture principles ask of a template, a .tsx file
   (docs/typescript-architecture-principles.md in etalii.adp, the category VIEW; README.md, "Templates"). */

const isTemplate = context => context.filename.endsWith('.tsx');
/* what a component is called: neither a helper, which begins with a small letter, nor a constant, all in capitals */
const isComponentName = name => /^[A-Z](?:$|.*[a-z])/.test(name);

/* every node under a node, itself first */
function* under(node) {
  yield node;
  for (const [key, held] of Object.entries(node)) {
    if (key === 'parent') {
      continue;
    }
    for (const one of Array.isArray(held) ? held : [held]) {
      if (typeof one?.type === 'string') {
        yield* under(one);
      }
    }
  }
}

/* what a template declares at its top, by its name */
const declaredIn = program =>
  program.body.flatMap(statement => {
    const said = statement.type === 'ExportNamedDeclaration' ? statement.declaration : statement;
    if (said?.type === 'FunctionDeclaration') {
      return [{ name: said.id.name, id: said.id, node: said, returns: said.returnType }];
    }
    return said?.type === 'VariableDeclaration'
      ? said.declarations
          .filter(one => one.id.type === 'Identifier')
          .map(one => ({ name: one.id.name, id: one.id, node: one, returns: one.init?.returnType }))
      : [];
  });
/* what a template imports that is markup itself: h of Preact, and the components of other templates */
const importedMarkup = program =>
  program.body
    .filter(statement => statement.type === 'ImportDeclaration' && statement.importKind !== 'type')
    .flatMap(({ source, specifiers }) =>
      specifiers
        .map(one => one.local.name)
        .filter(name => (source.value === 'preact' && name === 'h') || isComponentName(name)),
    );

/* A template holds markup and nothing else (ADP-VIEW-001): beside its components, a function that hands markup back or
   what is made of its components. */
const templateHoldsMarkup = {
  create: context => ({
    Program(program) {
      if (!isTemplate(context)) {
        return;
      }
      const declared = declaredIn(program).map(one => {
        const nodes = [...under(one.node)];
        return {
          ...one,
          draws: nodes.some(node => node.type === 'JSXElement' || node.type === 'JSXFragment'),
          names: new Set(nodes.filter(node => node.type === 'Identifier').map(node => node.name)),
        };
      });
      const markup = new Set(importedMarkup(program));
      const isMarkup = one => one.draws || [...one.names].some(name => name !== one.name && markup.has(name));
      for (let had = -1; had !== markup.size;) {
        had = markup.size;
        declared.filter(isMarkup).forEach(one => markup.add(one.name));
      }
      for (const one of declared) {
        const isDone = one.returns?.typeAnnotation.type === 'TSVoidKeyword';
        if (!isComponentName(one.name) && (isDone || !markup.has(one.name))) {
          context.report({
            node: one.id,
            message: `A template holds markup alone: put ${one.name} in the module beside it (README, Templates).`,
          });
        }
      }
    },
  }),
};

/* the hooks of Preact, which hold the state of a component and what it does */
const HOOKS =
  /^use(?:State|Reducer|Effect|LayoutEffect|Memo|Callback|Ref|Signal|Computed|SignalEffect|ErrorBoundary|ImperativeHandle)$/;
/* A component's state and what it does with it are in the hook named for it, in the module beside (ADP-VIEW-003). */
const hookBesideTemplate = {
  create: context => ({
    CallExpression(node) {
      if (isTemplate(context) && node.callee.type === 'Identifier' && HOOKS.test(node.callee.name)) {
        context.report({
          node,
          message: `Call ${node.callee.name} in the hook of the component, in the module beside the template (README, Templates).`,
        });
      }
    },
  }),
};

/* the one module that draws a dropdown */
const DROPDOWN = 'src/core/client/portal/tool/kit/controls/dropdown.tsx';
const ONE_DROPDOWN = 'Draw a dropdown with Dropdown of the tool kit, which has the one look of every dropdown.';
/* A reusable element of the interface is one shared component (ADP-VIEW-007). A row of tabs is held by
   test/unit/tabs.test.ts. */
const oneDropdown = {
  create: context => {
    if (context.filename.replaceAll('\\', '/').endsWith(DROPDOWN)) {
      return {};
    }
    return {
      JSXOpeningElement(node) {
        if (node.name.name === 'select') {
          context.report({ node, message: ONE_DROPDOWN });
        }
      },
      CallExpression(node) {
        const isDrawn = ['h', 'el', 'createElement'].includes(node.callee.name ?? node.callee.property?.name);
        if (isDrawn && node.arguments[0]?.value === 'select') {
          context.report({ node, message: ONE_DROPDOWN });
        }
      },
    };
  },
};

export const viewRules = {
  'hook-beside-template': hookBesideTemplate,
  'one-dropdown': oneDropdown,
  'template-holds-markup': templateHoldsMarkup,
};
