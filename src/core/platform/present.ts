/* A value the code knows is there, said so with a check rather than with `!` (ADP-SAFETY-006 of etalii.adp's
   TypeScript guiding principles): where it is missing after all, the error names what was missing and where, instead of
   a TypeError on undefined some lines further on, or an undefined that travels on unnoticed. */
export function present<T>(value: T | null | undefined, what: string): T {
  if (value === null || value === undefined) {
    throw new Error(`${what} is missing`);
  }
  return value;
}
