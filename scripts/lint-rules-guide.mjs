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

export const guideRules = { 'no-null-alias': noNullAlias };
