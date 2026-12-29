/* What kinds were called before (ToolKind.formerly, etalii.adp spec 117, FR-040): a type a kind was called before is
   read as the kind's, wherever a type is read, and written as it is called now. A file of its own that imports nothing,
   since the reading of .adp files and the kinds both ask it. */

/* the types kinds were called before, each with the type it is now, as the sets that were given say them
   (src/core/loader/set.ts, provideTools) */
const FORMER = new Map<string, string>();

/* Learns what the kinds, and the tools without one, were called before: adp/<former> is read as adp/<name> from now
   on. */
export function knowFormerly(
  kinds: ReadonlyArray<{ readonly name: string; readonly formerly?: readonly string[] }>,
): void {
  for (const kind of kinds) {
    for (const former of kind.formerly ?? []) {
      FORMER.set(`adp/${former}`, `adp/${kind.name}`);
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

/* the settings that are kept by what a tool is called: whether it is on, its version, and what is its own */
const KEPT_BY = new Set(['tools', 'toolVersions', 'toolSettings', 'toolOwn', 'toolSecrets']);

/* The settings of a file, by their keys as they are called now: one that is kept by what a tool was called before
   (toolSettings.speckit.check) is that of what it is called now, and where a file has both, the one of now holds. */
export function settingsNow<Value>(settings: Readonly<Record<string, Value>>): Record<string, Value> {
  const now = Object.entries(settings).map(([key, value]) => {
    const [of = '', name, ...rest] = key.split('.');
    const called = name && KEPT_BY.has(of) ? [of, typeNow(`adp/${name}`).slice('adp/'.length), ...rest].join('.') : key;
    return { called, value, former: called !== key };
  });
  return Object.fromEntries(
    [...now.filter(one => one.former), ...now.filter(one => !one.former)].map(one => [one.called, one.value]),
  );
}
