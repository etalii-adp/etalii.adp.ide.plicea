/* What nuget.org last said of the newest versions of the packages, kept for a person in the program's data folder by the
   calls (calls/calls.ts) and read by the agent's list_updates: the newest release, the newest prerelease after it, and
   the versions with a known vulnerability, of each package, by its id. It is a memory of what was looked up, never of a
   project. */
import { compareVersions, isPrerelease, type PackageBrief } from '../../format/nuget';

/** The name it is kept under. */
export const KNOWN = 'known.json';
/* how many packages are remembered, those looked up last */
const MOST = 1000;

export interface Remembered {
  readonly id: string;
  readonly release?: string;
  readonly prerelease?: string;
  /* the versions with a known vulnerability, each with how bad the worst is */
  readonly vulnerable: Readonly<Record<string, number>>;
  readonly at: string;
}
export type Known = Readonly<Record<string, Remembered>>;

/* What was kept of the packages from a file of its own, or nothing where it holds nothing that can be read. */
export function knownIn(text: string | null | undefined): Known {
  if (!text) {
    return {};
  }
  try {
    const read: unknown = JSON.parse(text);
    return read && typeof read === 'object' && !Array.isArray(read) ? (read as Known) : {};
  } catch {
    return {};
  }
}
/** The text to keep once more packages were looked up. */
export function knownWith(text: string | null, packages: readonly PackageBrief[], now = new Date()): string {
  const all = new Map(Object.entries(knownIn(text)));
  for (const one of packages) {
    const release = one.versions.find(each => !isPrerelease(each.version))?.version;
    const newest = one.versions[0]?.version;
    const key = one.id.toLowerCase();
    all.delete(key);
    all.set(key, {
      id: one.id,
      ...(release ? { release } : {}),
      ...(newest && (!release || compareVersions(newest, release) > 0) ? { prerelease: newest } : {}),
      vulnerable: Object.fromEntries(
        one.versions.flatMap(each => (each.vulnerable === undefined ? [] : [[each.version, each.vulnerable]])),
      ),
      at: now.toISOString(),
    });
  }
  return JSON.stringify(Object.fromEntries([...all].slice(-MOST)));
}
