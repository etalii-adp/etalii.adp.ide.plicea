/* Lint rules of our own, which Oxlint runs beside its own ones (`jsPlugins` of .oxlintrc.json). Each finds what
   SonarQube reports and no rule of Oxlint does (docs/lint-rules.md). */
import { analyse } from 'scslre';

/* The regular expression a node writes: a literal, or RegExp called with texts alone. */
function expressionOf(node) {
  if (node.type === 'Literal') return node.regex && { source: node.regex.pattern, flags: node.regex.flags };
  const [source, flags] = node.arguments;
  const isText = one => one?.type === 'Literal' && typeof one.value === 'string';
  if (node.callee.type !== 'Identifier' || node.callee.name !== 'RegExp' || !isText(source)) return undefined;
  if (flags && !isText(flags)) return undefined;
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

/* An empty list without a first value throws (Sonar's S6959). */
const reduceInitialValue = {
  create: context => ({
    CallExpression(node) {
      const { callee } = node;
      if (callee.type !== 'MemberExpression' || callee.computed || node.arguments.length !== 1) return;
      if (callee.property.name === 'reduce' || callee.property.name === 'reduceRight') {
        context.report({ node: callee.property, message: `Give ${callee.property.name}() the value it starts with.` });
      }
    },
  }),
};

export default {
  meta: { name: 'plicea' },
  rules: { 'linear-regex': linearRegex, 'reduce-initial-value': reduceInitialValue },
};
