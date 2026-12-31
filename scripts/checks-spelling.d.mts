/* The types of checks-spelling.mjs, for the tests that call it. */
export function spelledHere(name: string): string;
export function spellingIn(
  texts: Readonly<Record<string, string>>,
  kept: Readonly<Record<string, { readonly why?: string; readonly names?: readonly string[] }>>,
): string[];
