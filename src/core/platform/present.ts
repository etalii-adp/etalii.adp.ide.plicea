/* A value the code knows is there, said so with a check rather than with `!` (ADP-SAFETY-006 of etalii.adp's
   TypeScript guiding principles): where it is missing after all, the error names what was missing and where, instead of
   a TypeError on undefined some lines further on, or an undefined that travels on unnoticed. */
export function present<T>(value: T | null | undefined, what: string): T {
  if (value === null || value === undefined) {
    throw new Error(`${what} is missing`);
  }
  return value;
}

/* A value whose type says that it is there and that may be missing after all: what some browsers lack, and what someone
   else wrote or an older Plicea kept. The code that reads it says so with this and looks whether it is there. */
export function perhaps<T>(value: T): T | undefined {
  return value;
}
