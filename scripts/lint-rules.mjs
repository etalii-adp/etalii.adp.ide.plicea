/* Lint rules of our own, which Oxlint runs beside its own ones (`jsPlugins` of .oxlintrc.json). Each finds what
   SonarQube reports and no rule of Oxlint does (docs/lint-rules.md). */
import { architectureRules } from './lint-rules-architecture.mjs';
import { isIP } from 'node:net';
import { RegExpParser, visitRegExpAST } from '@eslint-community/regexpp';
import { analyse } from 'scslre';
import { guideRules } from './lint-rules-guide.mjs';
import { securityRules } from './lint-rules-security.mjs';
import { expressionOf, isSaid } from './lint-rules-shared.mjs';
import { slipRules } from './lint-rules-slips.mjs';
import { viewRules } from './lint-rules-views.mjs';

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

/* The addresses that say nothing of a network: this computer, every one, and those kept for documentation. */
const SAYS_NO_NETWORK =
  /^(?:127\.|0\.0\.0\.0$|255\.255\.255\.255$|192\.0\.2\.|198\.51\.100\.|203\.0\.113\.|::1?$|2001:db8:)/i;

/* An IP address written in the code cannot be set where Plicea runs (Sonar's S1313). One that is only an example, as
   in a field a user fills in, says NOSONAR and the reason in a comment on its line, which quiets SonarQube too. */
const noFixedAddress = {
  create: context => ({
    Literal(node) {
      if (typeof node.value !== 'string') {
        return;
      }
      const [address, bits] = node.value.split('/');
      if (!isIP(address) || (bits !== undefined && !/^\d{1,3}$/.test(bits)) || SAYS_NO_NETWORK.test(address)) {
        return;
      }
      if (!isSaid(context, node)) {
        context.report({ node, message: 'Take this address from a setting, or say with NOSONAR why it stands here.' });
      }
    },
  }),
};

/* Whether a text that stands in for what an expression found (`$1`, `$<name>`) names a group the expression lacks. */
export function namesNoGroup({ source, flags }, written) {
  let pattern;
  try {
    pattern = new RegExpParser().parsePattern(source, undefined, undefined, {
      unicode: flags.includes('u'),
      unicodeSets: flags.includes('v'),
    });
  } catch {
    return false; // no regular expression, which the compiler says
  }
  let groups = 0;
  const names = new Set();
  visitRegExpAST(pattern, {
    onCapturingGroupEnter(group) {
      groups++;
      if (group.name) {
        names.add(group.name);
      }
    },
  });
  for (const [, number, name] of written.replaceAll('$$', '').matchAll(/\$(?:(\d{1,2})|<([^>]*)>)/g)) {
    if (number === undefined ? names.size > 0 && !names.has(name) : Number(number) > groups || Number(number) === 0) {
      return true;
    }
  }
  return false;
}

/* `'012'.replace(/^0(1)/, '$10')` reads as group 10, which is not there (Sonar's S6328). */
const replacedGroups = {
  create: context => ({
    CallExpression(node) {
      const { callee } = node;
      const [found, written] = node.arguments;
      if (callee.type !== 'MemberExpression' || !['replace', 'replaceAll'].includes(callee.property.name)) {
        return;
      }
      if (!found?.regex || written?.type !== 'Literal' || typeof written.value !== 'string') {
        return;
      }
      if (namesNoGroup({ source: found.regex.pattern, flags: found.regex.flags }, written.value)) {
        context.report({ node: written, message: 'This names a group the regular expression does not have.' });
      }
    },
  }),
};

/* A state set from the state before it takes it as an argument: `this.state` may be an older one (Sonar's S6756). */
const stateFromCallback = {
  create: context => ({
    'CallExpression[callee.property.name="setState"] > ObjectExpression MemberExpression[object.type="ThisExpression"][property.name="state"]'(
      node,
    ) {
      context.report({ node, message: 'Give setState a function, which is handed the state it follows.' });
    },
  }),
};

/* The methods of a list that hand their callback more than the item: its index, and the list. */
const HANDS_MORE = new Set(['every', 'filter', 'find', 'findIndex', 'flatMap', 'forEach', 'map', 'some']);

/* A function passed by its name is handed the index and the list as well, which its later parameters then take for
   what they are for (Sonar's S7727): `reduce(both, first)`, and `map(shown)` where `shown` has a second parameter or,
   in a script, was itself handed in. */
const callbackTakesItsOwn = {
  create(context) {
    const takes = new Map();
    const keep = (name, parameters) => {
      if (name) {
        /* of functions with one name, each in a place of its own, the one that takes least is meant */
        takes.set(name, Math.min(parameters.length, takes.get(name) ?? parameters.length));
      }
    };
    const passed = [];
    /* a function a script was handed: nothing there says how many parameters it has, as a type does in TypeScript */
    const typed = /\.[cm]?tsx?$/.test(context.filename);
    const handedIn = new Set();
    const isHandedIn = ({ name, parent }) => {
      for (let node = parent; node; node = node.parent) {
        if (node.params?.some(one => (one.type === 'AssignmentPattern' ? one.left : one).name === name)) {
          return true;
        }
      }
      return false;
    };
    return {
      FunctionDeclaration: node => {
        keep(node.id?.name, node.params);
      },
      VariableDeclarator(node) {
        if (node.init?.type === 'ArrowFunctionExpression' || node.init?.type === 'FunctionExpression') {
          keep(node.id.name, node.init.params);
        }
      },
      CallExpression(node) {
        const [callback] = node.arguments;
        if (node.callee.type === 'MemberExpression' && !node.callee.computed && callback?.type === 'Identifier') {
          if (!typed && isHandedIn(callback)) {
            handedIn.add(callback);
          }
          passed.push([node.callee.property.name, callback]);
        }
      },
      'Program:exit'() {
        for (const [method, callback] of passed) {
          const count = callback.name === 'parseInt' || handedIn.has(callback) ? 2 : (takes.get(callback.name) ?? 0);
          const isReduce = method === 'reduce' || method === 'reduceRight';
          if (isReduce ? count > 0 : HANDS_MORE.has(method) && count > 1) {
            context.report({
              node: callback,
              message: `Call ${callback.name} in a function of its own: ${method} hands it more than it is written for.`,
            });
          }
        }
      },
    };
  },
};

/* The scripts' twin of typescript/require-array-sort-compare, which needs types: sort() alone does not say its order
   (Sonar's S2871). */
const sortCompare = {
  create: context => ({
    CallExpression(node) {
      const { callee } = node;
      const name = callee.type === 'MemberExpression' && !callee.computed ? callee.property.name : undefined;
      if ((name === 'sort' || name === 'toSorted') && !node.arguments.length) {
        context.report({
          node: callee.property,
          message: `Give ${name}() the order: textOrder of order.mjs for names.`,
        });
      }
    },
  }),
};

/* A type is named for what it is, not for how it is declared: no `IShape`, `ShapeInterface` or `ShapeType`
   (ADP-NAMING-006). */
const typeNames = {
  create(context) {
    const look = ({ id }) => {
      if (/^I[A-Z][a-z]|.(?:Interface|Type)$/.test(id.name)) {
        context.report({
          node: id,
          message: `Name ${id.name} for what it is, without an I before or a Type after it.`,
        });
      }
    };
    return {
      TSInterfaceDeclaration: look,
      TSTypeAliasDeclaration: look,
      ClassDeclaration: node => {
        if (node.id) {
          look(node);
        }
      },
    };
  },
};

/* a comment that says something, and is not the heading of a part of a file, as "---- the sorts ----" */
const HEADING = /^[\s*]*[-=]{2,}/;
const isSaidOf = comment => comment.type === 'Block' && !HEADING.test(comment.value);

/* What a module exports that others call or build on, a function, a class, an interface or a type, says above itself
   what it is for, in a comment of its own (ADP-DOC-001). A second signature of an overloaded function shares the
   comment of the first, and a declaration file (.d.ts) leans on the comments of its module. The heading of a part of a
   file says nothing of the export under it. */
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
      const said = context.sourceCode.getCommentsBefore(node).some(isSaidOf);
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

// oxlint-disable-next-line import/no-default-export -- Oxlint takes a plugin as the default of its module
export default {
  meta: { name: 'plicea' },
  rules: {
    ...architectureRules,
    ...viewRules,
    ...guideRules,
    ...securityRules,
    ...slipRules,
    'callback-takes-its-own': callbackTakesItsOwn,
    'clear-anchors': clearAnchors,
    'documented-exports': documentedExports,
    'linear-regex': linearRegex,
    'no-fixed-address': noFixedAddress,
    'reduce-initial-value': reduceInitialValue,
    'replaced-groups': replacedGroups,
    'sort-compare': sortCompare,
    'state-from-callback': stateFromCallback,
    'type-names': typeNames,
  },
};
