/* What several of our own lint rules (lint-rules.mjs) read in the code. */

/* The regular expression a node writes: a literal, or RegExp called with texts alone. */
export function expressionOf(node) {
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

/* Whether a comment on the line of a node says NOSONAR and the reason, which quiets SonarQube too. */
export const isSaid = (context, node) =>
  context.sourceCode
    .getAllComments()
    .some(one => one.loc.start.line === node.loc.start.line && /\bNOSONAR\b\W+\w/.test(one.value));
