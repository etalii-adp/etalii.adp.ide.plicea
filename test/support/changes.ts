/* Changes to a parsed document that a test makes at any depth, to see what is said of the wrong one: each names the
   member by its path, as layers[0].name, and fails on a path the document does not have. */
export type Change = (document: unknown) => void;

function holding(document: unknown, path: string): { of: Record<string, unknown>; member: string } {
  const members = path.split(/[.[\]]+/).filter(Boolean);
  const member = members.pop() ?? '';
  let of = document;
  for (const one of members) {
    of = of && typeof of === 'object' ? (of as Record<string, unknown>)[one] : undefined;
  }
  if (!of || typeof of !== 'object') {
    throw new Error(`The document has nothing that holds ${path}`);
  }
  return { of: of as Record<string, unknown>, member };
}

/** The document without a member. */
export const without =
  (path: string): Change =>
  document => {
    const { of, member } = holding(document, path);
    if (!Object.hasOwn(of, member)) {
      throw new Error(`The document has no ${path} to take out`);
    }
    Reflect.deleteProperty(of, member);
  };
/** The document with another value in a member, or with a member it did not have. */
export const having =
  (path: string, value: unknown): Change =>
  document => {
    const { of, member } = holding(document, path);
    of[member] = value;
  };
