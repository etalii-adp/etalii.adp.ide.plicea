/* The lint rules of our own that hold what the guiding principles ask (docs/typescript-guiding-principles.md in
   etalii.adp) and no rule of Oxlint finds. */

/* the members of a union, those of a union in brackets in it too */
const membersOf = type =>
  type.type === 'TSParenthesizedType'
    ? membersOf(type.typeAnnotation)
    : type.type === 'TSUnionType'
      ? type.types.flatMap(membersOf)
      : [type];

/* A type by a name that also stands for nothing hides at every use that there may be nothing (ADP-NULL-005). A union
   that holds `false` too is what a list leaves out, `open && <Row />`, and no value that may be missing. */
const noNullAlias = {
  create: context => ({
    TSTypeAliasDeclaration(node) {
      const members = membersOf(node.typeAnnotation);
      const nothing = members.find(one => one.type === 'TSNullKeyword' || one.type === 'TSUndefinedKeyword');
      const isLeftOut = members.some(one => one.type === 'TSLiteralType' && one.literal.value === false);
      if (nothing && members.length > 1 && !isLeftOut) {
        const word = nothing.type === 'TSNullKeyword' ? 'null' : 'undefined';
        context.report({
          node: node.id,
          message: `Take ${word} out of the type ${node.id.name}, and write "| ${word}" where it is used.`,
        });
      }
    },
  }),
};

/* The value under the brackets around it. */
const bared = node => (node?.type === 'ParenthesizedExpression' ? bared(node.expression) : node);
/* `as const` says how a literal is read, and asserts nothing. */
const isConst = type => type.type === 'TSTypeReference' && type.typeName.name === 'const';

/* An assertion of an assertion, `value as unknown as Item`, turns off what the compiler still checks of one: that the
   two types have anything to do with each other (ADP-SAFETY-004). */
const noDoubleAssertion = {
  create: context => ({
    TSAsExpression(node) {
      const inner = bared(node.expression);
      if (inner.type === 'TSAsExpression' && !isConst(inner.typeAnnotation)) {
        context.report({
          node,
          message:
            'An assertion of an assertion checks nothing. docs/lint-rules.md says what to write instead (no-double-assertion).',
        });
      }
    },
  }),
};

/* The names of an object are texts to TypeScript, as the object may hold more than its type tells; an assertion only
   says that it does not (ADP-COLLECTION-002). */
const noAssertedKeys = {
  create: context => ({
    TSAsExpression(node) {
      const call = bared(node.expression);
      const callee = call.type === 'CallExpression' ? call.callee : undefined;
      if (
        callee?.type === 'MemberExpression' &&
        callee.object.name === 'Object' &&
        ['keys', 'entries'].includes(callee.property.name)
      ) {
        context.report({
          node,
          message: `Use namesIn or membersIn of src/core/platform/fields.ts instead of asserting what Object.${callee.property.name} gives.`,
        });
      }
    },
  }),
};

/* An enum is code of TypeScript's own, which JavaScript does not have (ADP-ENUM-001). */
const noEnum = {
  create: context => ({
    TSEnumDeclaration(node) {
      context.report({
        node,
        message:
          'A union of string literals, or an object as const with its type, says the same as an enum in JavaScript.',
      });
    },
  }),
};

/* The signature of a function says the types of what it takes, so a comment that says them too can only come to differ
   (ADP-DOC-002). In JavaScript the comment is the one place to say them. */
const noTypesInComments = {
  create: context => ({
    Program() {
      if (/\.[cm]?jsx?$/.test(context.filename)) {
        return;
      }
      for (const comment of context.sourceCode.getAllComments()) {
        if (/@(?:param|returns?)\s*\{/.test(comment.value)) {
          context.report({ loc: comment.loc, message: 'The signature says the type; leave it out of the comment.' });
        }
      }
    },
  }),
};

export const guideRules = {
  'no-asserted-keys': noAssertedKeys,
  'no-double-assertion': noDoubleAssertion,
  'no-enum': noEnum,
  'no-null-alias': noNullAlias,
  'no-types-in-comments': noTypesInComments,
};
