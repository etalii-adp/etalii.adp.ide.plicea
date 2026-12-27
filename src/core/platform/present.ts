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

/* A text that says something, or nothing at all: for a text that is typed, or read from a file, where an empty one
   means that none was given. `nonEmpty(name) ?? 'Untitled'` takes the default for an empty name too, and says so;
   `name ?? 'Untitled'` keeps it (ADP-NULL-008). */
export function nonEmpty(text: string | null | undefined): string | undefined {
  return text === null || text === '' ? undefined : text;
}

/* A number other than nought, or nothing at all: for a size or a moment where nought, as what is not a number, means
   that none is known. `nonZero(box.width) ?? 220` says it as nonEmpty does for a text. */
export function nonZero(number: number | null | undefined): number | undefined {
  return number === null || number === 0 || Number.isNaN(number) ? undefined : number;
}
