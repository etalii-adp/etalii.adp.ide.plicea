/* A text that says something, or nothing at all: for a text that is typed, or read from a file, where an empty one
   means that none was given. `nonEmpty(name) ?? 'Untitled'` takes the default for an empty name too, and says so;
   `name ?? 'Untitled'` keeps it (ADP-NULL-008). The scripts' own nonEmpty, as src/core/platform/present.ts has the
   program's. */
export const nonEmpty = text => (text === null || text === '' ? undefined : text);
