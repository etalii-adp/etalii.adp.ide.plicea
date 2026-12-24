/* Lint rules of our own, which Oxlint runs beside its own ones (`jsPlugins` of .oxlintrc.json). Each finds what
   SonarQube reports and no rule of Oxlint does (docs/lint-rules.md). */
import { RegExpParser } from '@eslint-community/regexpp';
import { analyse } from 'scslre';

/* The regular expression a node writes: a literal, or RegExp called with texts alone. */
function expressionOf(node) {
  if (node.type === 'Literal') {
    return node.regex && { source: node.regex.pattern, flags: node.regex.flags };
  }
  const [source, flags] = node.arguments;
  const isText = one => one?.type === 'Literal' && typeof one.value === 'string';
  if (node.callee.type !== 'Identifier' || node.callee.name !== 'RegExp' || !isText(source)) {
    return undefined;
  }
  if (flags && !isText(flags)) {
    return undefined;
  }
  return { source: source.value, flags: flags?.value ?? '' };
}

/* How a regular expression goes back over its text more than once, or nothing: `exponential` or `polynomial`. */
export function slowness(expression) {
  try {
    const { reports } = analyse(expression);
    return reports.length ? (reports.some(one => one.exponential) ? 'exponential' : 'polynomial') : undefined;
  } catch {
    return undefined; // no regular expression, which the compiler says
  }
}

/* A long text can keep such an expression busy for seconds (Sonar's S8786 and S5852). */
const linearRegex = {
  create(context) {
    const look = node => {
      const expression = expressionOf(node);
      const how = expression && slowness(expression);
      if (how) {
        context.report({
          node,
          message: `This regular expression takes ${how} time on a long text. docs/lint-rules.md says how to write it.`,
        });
      }
    };
    return { Literal: look, NewExpression: look, CallExpression: look };
  },
};

/* Whether a `^` or `$` holds for one of the alternatives where it reads as if it held for them all: it stands at the
   very start or end of the expression, and none stands anywhere else around a `|`. `^a|b$`, one at each end of two
   alternatives, is how the start and the end of a text are found, and is left. */
export function isAnchorUnclear({ source, flags }) {
  let alternatives;
  try {
    ({ alternatives } = new RegExpParser().parsePattern(source, undefined, undefined, {
      unicode: flags.includes('u'),
      unicodeSets: flags.includes('v'),
    }));
  } catch {
    return false; // no regular expression, which the compiler says
  }
  if (alternatives.length < 2) {
    return false;
  }
  const isAnchor = one => one?.type === 'Assertion' && (one.kind === 'start' || one.kind === 'end');
  const edges = alternatives.flatMap(({ elements }) => [isAnchor(elements[0]), isAnchor(elements.at(-1))]);
  const [first, last] = [edges[0], edges.at(-1)];
  if (edges.slice(1, -1).includes(true) || (alternatives.length === 2 && first && last)) {
    return false;
  }
  return first || last;
}

/* `/^a|b|c/` looks for `^a`, `b` or `c`, which is seldom what was meant (Sonar's S5850). */
const clearAnchors = {
  create(context) {
    const look = node => {
      const expression = expressionOf(node);
      if (expression && isAnchorUnclear(expression)) {
        context.report({
          node,
          message: 'Say with (?:...) what the ^ or $ of this regular expression holds for: one alternative, or all.',
        });
      }
    };
    return { Literal: look, NewExpression: look, CallExpression: look };
  },
};

/* An empty list without a first value throws (Sonar's S6959). */
const reduceInitialValue = {
  create: context => ({
    CallExpression(node) {
      const { callee } = node;
      if (callee.type !== 'MemberExpression' || callee.computed || node.arguments.length !== 1) {
        return;
      }
      if (callee.property.name === 'reduce' || callee.property.name === 'reduceRight') {
        context.report({ node: callee.property, message: `Give ${callee.property.name}() the value it starts with.` });
      }
    },
  }),
};

/* What a module exports that others call or build on, a function, a class, an interface or a type, says above itself
   what it is for, in a comment of its own (ADP-DOC-001). A second signature of an overloaded function shares the
   comment of the first, and a declaration file (.d.ts) leans on the comments of its module. */
const documentedExports = {
  meta: {
    schema: [
      {
        type: 'object',
        properties: { kinds: { type: 'array', items: { enum: ['function', 'class', 'interface', 'type'] } } },
        additionalProperties: false,
      },
    ],
  },
  create(context) {
    if (/\.d\.[cm]?ts$/.test(context.filename)) {
      return {}; // a declaration file restates a module whose own code says what each export is for
    }
    /* the kinds of export it holds for, by default all four: { kinds: ['function', 'class', 'interface', 'type'] } */
    const asked = new Set(context.options[0]?.kinds ?? ['function', 'class', 'interface', 'type']);
    const NODES = {
      function: ['FunctionDeclaration', 'TSDeclareFunction'],
      class: ['ClassDeclaration'],
      interface: ['TSInterfaceDeclaration'],
      type: ['TSTypeAliasDeclaration'],
    };
    const kinds = new Set(Object.entries(NODES).flatMap(([kind, nodes]) => (asked.has(kind) ? nodes : [])));
    let named = '';
    const look = node => {
      const declared = node.declaration;
      if (!declared || !kinds.has(declared.type)) {
        named = '';
        return;
      }
      const name = declared.id?.name ?? 'default';
      const again =
        name === named && (declared.type === 'FunctionDeclaration' || declared.type === 'TSDeclareFunction');
      named = name;
      if (again) {
        return;
      }
      const said = context.sourceCode.getCommentsBefore(node).some(comment => comment.type === 'Block');
      if (!said) {
        const what =
          { ClassDeclaration: 'class', TSInterfaceDeclaration: 'interface', TSTypeAliasDeclaration: 'type' }[
            declared.type
          ] ?? 'function';
        context.report({
          node: declared.id ?? node,
          message: `Say in a comment above the exported ${what} ${name} what it is for.`,
        });
      }
    };
    return {
      ExportNamedDeclaration: look,
      ExportDefaultDeclaration: look,
      ':matches(Program > :not(ExportNamedDeclaration, ExportDefaultDeclaration))'() {
        named = '';
      },
    };
  },
};

export default {
  meta: { name: 'plicea' },
  rules: {
    'clear-anchors': clearAnchors,
    'documented-exports': documentedExports,
    'linear-regex': linearRegex,
    'reduce-initial-value': reduceInitialValue,
  },
};
