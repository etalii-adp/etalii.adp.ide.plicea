/* What kinds were called before (ToolKind.formerly, etalii.adp spec 117, FR-040): a type a kind was called before is
   read as the kind's, wherever a type is read, and written as it is called now. A file of its own that imports nothing,
   since the reading of .adp files and the kinds both ask it. */

/* the types kinds were called before, each with the type it is now, as the sets that were given say them
   (src/core/loader/set.ts, provideTools) */
const FORMER = new Map<string, string>();

/* Learns what the kinds were called before: adp/<former> is read as adp/<called> from now on. */
export function knowFormerly(
  kinds: ReadonlyArray<{ readonly called: string; readonly formerly?: readonly string[] }>,
): void {
  for (const kind of kinds) {
    for (const former of kind.formerly ?? []) {
      FORMER.set(`adp/${former}`, `adp/${kind.called}`);
    }
  }
}

/* A type as it is called now: one a kind was called before is the kind's, with its version (adp/data-geojson@0.0.1 is
   adp/data-gis-geojson@0.0.1); any other is itself. */
export const typeNow = (type: string): string => {
  const at = type.indexOf('@');
  const bare = at < 0 ? type : type.slice(0, at);
  const now = FORMER.get(bare);
  return now ? now + (at < 0 ? '' : type.slice(at)) : type;
};
