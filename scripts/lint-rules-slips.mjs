/* Our own lint rules (lint-rules.mjs) for code that reads as if it does something else: a loop that moves its own
   counter, a fraction compared as if it were exact, a character nobody sees, and a test file without a test. */
import { RegExpParser, visitRegExpAST } from '@eslint-community/regexpp';
import { expressionOf } from './lint-rules-shared.mjs';

/* the names a for loop moves in its last part: `at++`, `at += 2` or `at++, to--` */
const countersOf = update => {
  if (update?.type === 'SequenceExpression') {
    return update.expressions.flatMap(countersOf);
  }
  const moved = update?.type === 'UpdateExpression' ? update.argument : update?.left;
  return moved?.type === 'Identifier' ? [moved.name] : [];
};

/* A for loop that sets its counter anew in its body no longer goes the way its head says (Sonar's S2310). Skipping
   ahead, `at++` or `at += 2`, is left. */
const steadyCounter = {
  create(context) {
    /* the counters of the loops whose body is being read, the innermost last */
    const counted = [];
    return {
      'ForStatement > .body'(node) {
        counted.push(countersOf(node.parent.update));
      },
      'ForStatement > .body:exit'() {
        counted.pop();
      },
      'AssignmentExpression[operator="="][left.type="Identifier"]'(node) {
        if (counted.some(names => names.includes(node.left.name))) {
          context.report({
            node,
            message: `The loop counts with ${node.left.name}: skip ahead with +=, or write it as a while loop.`,
          });
        }
      },
    };
  },
};

/** Whether a number as it is written has no exact value in the computer, as 0.1 has none and 0.5 has. */
export function isInexact(raw) {
  const written = /^(\d*)(?:\.(\d*))?(?:e([+-]?\d+))?$/i.exec(raw.replaceAll('_', ''));
  if (!written) {
    return false; // hexadecimal, octal or binary, which are whole
  }
  const [, whole, part = '', power = '0'] = written;
  const places = part.length - Number(power);
  return places > 0 && BigInt(whole + part) % 5n ** BigInt(places) > 0n;
}

/* `0.1 + 0.2 === 0.3` is false (Sonar's S1244). */
const noEqualFraction = {
  create: context => ({
    'BinaryExpression[operator=/^[!=]==?$/]'(node) {
      const isFraction = one => {
        const number = one.type === 'UnaryExpression' ? one.argument : one;
        return number.type === 'Literal' && typeof number.value === 'number' && isInexact(number.raw);
      };
      if (isFraction(node.left) || isFraction(node.right)) {
        context.report({ node, message: 'Compare with how far the two may be apart: a fraction is seldom exact.' });
      }
    },
  }),
};

/* The control characters of an expression that are looked for one by one. Left are a tab and a line's end, a class that
   holds a range of them, as every check of a name or a text does, and the start of an escape code (`\u001b[`). */
export function hiddenCharacters({ source, flags }) {
  let pattern;
  try {
    pattern = new RegExpParser().parsePattern(source, undefined, undefined, {
      unicode: flags.includes('u'),
      unicodeSets: flags.includes('v'),
    });
  } catch {
    return []; // no regular expression, which the compiler says
  }
  const found = [];
  visitRegExpAST(pattern, {
    onCharacterEnter(one) {
      const { parent, raw, value } = one;
      if (value > 0x1f || !/^(?:\\[ux]|[^\\])/.test(raw) || raw === '\t' || raw === '\n') {
        return;
      }
      const isRanged =
        parent.type === 'CharacterClassRange' ||
        (parent.type === 'CharacterClass' &&
          parent.elements.some(other => other.type === 'CharacterClassRange' && other.min.value <= 0x1f));
      const next = parent.type === 'Alternative' ? parent.elements[parent.elements.indexOf(one) + 1] : undefined;
      if (!isRanged && !(value === 0x1b && next?.raw === String.raw`\[`)) {
        found.push(raw);
      }
    },
  });
  return found;
}

/* A character nobody sees is most often a slip in a regular expression (Sonar's S6324). */
const noHiddenCharacter = {
  create(context) {
    const look = node => {
      const expression = expressionOf(node);
      const [first] = expression ? hiddenCharacters(expression) : [];
      if (first) {
        context.report({
          node,
          message: `Name the character ${JSON.stringify(first)} in a constant, and make the expression with it.`,
        });
      }
    };
    return { Literal: look, NewExpression: look, CallExpression: look };
  },
};

/* A test file whose tests cannot be seen in it may well have none (Sonar's S2187). */
const holdsTests = {
  create(context) {
    if (!/\.test\.[cm]?[jt]sx?$/.test(context.filename)) {
      return {};
    }
    let holds = false;
    return {
      CallExpression({ callee }) {
        const name = callee.type === 'MemberExpression' ? callee.object.name : callee.name;
        holds ||= name === 'test' || name === 'it';
      },
      'Program:exit'(node) {
        if (!holds) {
          context.report({ node, message: 'Call test() in this file for each test it runs.' });
        }
      },
    };
  },
};

export const slipRules = {
  'holds-tests': holdsTests,
  'no-equal-fraction': noEqualFraction,
  'no-hidden-character': noHiddenCharacter,
  'steady-counter': steadyCounter,
};
