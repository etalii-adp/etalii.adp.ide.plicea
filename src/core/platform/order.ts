/* The order a list of names is kept in where it is written, compared or shown as a set: by the UTF-16 code units of
   each name, as Array.prototype.sort orders text without a compare. Said once, so that every sort says which order it
   means (Sonar S2871, oxlint require-array-sort-compare) and none falls to a locale's order by accident, which would
   change what git, a file or a check holds from one computer to another. */
export const textOrder = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);
