/* What both sides of the tool know of NuGet: how its versions are read and ordered
   (https://learn.microsoft.com/nuget/concepts/package-versioning), and the shapes of what the service answers of a
   package. Nothing here reaches a network. */

/** A version of a package as nuget.org knows it. */
export interface KnownVersion {
  readonly version: string;
  /* the worst of its known vulnerabilities, 0 low, 1 moderate, 2 high, 3 critical */
  readonly vulnerable?: number;
  readonly deprecated?: true;
}
/** What a list of packages shows of one: its versions that are listed, the newest first. */
export interface PackageBrief {
  readonly id: string;
  readonly icon?: string;
  readonly versions: readonly KnownVersion[];
}
/** What was asked of several packages: those that are known, and the ids nuget.org has no package of. */
export interface PackagesFound {
  readonly packages: readonly PackageBrief[];
  readonly unknown: readonly string[];
  /* why nothing newer can be looked up here, where the program reaches no network for its tools */
  readonly offline?: string;
}
/** A package another needs, and the versions of it that fit. */
export interface PackageDependency {
  readonly id: string;
  readonly range: string;
}
/** What the details show of one version of a package. */
export interface PackageDetails {
  readonly id: string;
  readonly version: string;
  readonly icon?: string;
  readonly authors: string;
  readonly description: string;
  readonly license: string;
  readonly licenseUrl?: string;
  readonly projectUrl?: string;
  readonly published?: string;
  readonly tags: readonly string[];
  readonly frameworks: ReadonlyArray<{
    readonly framework: string;
    readonly dependencies: readonly PackageDependency[];
  }>;
  readonly vulnerabilities: ReadonlyArray<{ readonly severity: number; readonly url: string }>;
  readonly deprecation?: string;
}
/** A package a search found. */
export interface FoundPackage {
  readonly id: string;
  readonly version: string;
  readonly icon?: string;
  readonly authors: string;
  readonly description: string;
  readonly downloads: number;
  readonly verified: boolean;
}
export interface SearchFound {
  readonly total: number;
  readonly packages: readonly FoundPackage[];
}
/** A package the last restore of a project brought along because another needs it: its version, and which need it. */
export interface BroughtPackage {
  readonly id: string;
  readonly version: string;
  readonly requiredBy: readonly string[];
}
/** What the last restore of a project came to; not restored where its folder holds none. */
export interface RestoredProject {
  readonly path: string;
  readonly restored: boolean;
  readonly brought: readonly BroughtPackage[];
}

/** How bad a vulnerability is, in a word. */
export const severityOf = (severity: number): string => ['low', 'moderate', 'high', 'critical'][severity] ?? 'unknown';

interface Read {
  readonly numbers: readonly number[];
  readonly labels: readonly string[];
}
const VERSION = /^(\d+(?:\.\d+){0,3})(?:-([0-9A-Za-z.-]+))?(?:\+[0-9A-Za-z.-]+)?$/;
const read = (version: string): Read | undefined => {
  const match = VERSION.exec(version.trim());
  return match
    ? { numbers: (match[1] ?? '').split('.').map(Number), labels: match[2] ? match[2].split('.') : [] }
    : undefined;
};
/** The one version a version of a package file names: 13.0.1 itself, or that of [13.0.1]; nothing where it is a range
    or floats (8.*). */
export const exactOf = (version: string): string | undefined => {
  const bare = /^\[([^,\]]+)\]$/.exec(version.trim())?.[1] ?? version.trim();
  return read(bare) ? bare : undefined;
};
/** Whether a version is a prerelease. */
export const isPrerelease = (version: string): boolean => !!read(version)?.labels.length;

const compareLabels = (a: readonly string[], b: readonly string[]): number => {
  if (!a.length || !b.length) {
    /* a release comes after its prereleases */
    return Math.sign(b.length - a.length);
  }
  for (let at = 0; at < Math.max(a.length, b.length); at++) {
    const [one, other] = [a[at], b[at]];
    if (one === undefined || other === undefined) {
      return one === undefined ? -1 : 1;
    }
    const numbers = [/^\d+$/.test(one), /^\d+$/.test(other)];
    if (numbers[0] !== numbers[1]) {
      return numbers[0] ? -1 : 1;
    }
    const [left, right] = [one.toLowerCase(), other.toLowerCase()];
    const order = numbers[0] ? Number(one) - Number(other) : left < right ? -1 : left > right ? 1 : 0;
    if (order) {
      return Math.sign(order);
    }
  }
  return 0;
};
/** The order of two versions, as NuGet orders them: below 0 where the first is the older one. One that is no version
    comes before every version. */
export function compareVersions(a: string, b: string): number {
  const [one, other] = [read(a), read(b)];
  if (!one || !other) {
    return Number(!!one) - Number(!!other);
  }
  for (let at = 0; at < 4; at++) {
    const order = (one.numbers[at] ?? 0) - (other.numbers[at] ?? 0);
    if (order) {
      return Math.sign(order);
    }
  }
  return compareLabels(one.labels, other.labels);
}
/** The newest version of a package after the one that holds, or nothing where it is the newest: a prerelease only where
    they are asked for, or where the one that holds is one itself. Those that fits refuses are left out. */
export function newerThan(
  brief: PackageBrief | undefined,
  version: string,
  prerelease: boolean,
  fits: (version: string) => boolean = () => true,
): string | undefined {
  const now = exactOf(version);
  if (!brief || now === undefined) {
    return undefined;
  }
  const early = prerelease || isPrerelease(now);
  return brief.versions.find(
    one => (early || !isPrerelease(one.version)) && compareVersions(one.version, now) > 0 && fits(one.version),
  )?.version;
}
/** The newest version of a package, a prerelease only where they are asked for or it has no other. */
export const newestOf = (brief: PackageBrief | undefined, prerelease: boolean): string | undefined =>
  (brief?.versions.find(one => prerelease || !isPrerelease(one.version)) ?? brief?.versions[0])?.version;
/** What is known of one version of a package. */
export const knownOf = (brief: PackageBrief | undefined, version: string): KnownVersion | undefined => {
  const exact = exactOf(version);
  return exact === undefined ? undefined : brief?.versions.find(one => compareVersions(one.version, exact) === 0);
};

/** A range of versions as Rider says it: at least 13.0.1 for [13.0.1, ), and any other as NuGet writes it. */
export const rangeSaid = (range: string): string => {
  const least = /^\[([^,]+),\s*\)$/.exec(range.trim())?.[1];
  return least ? `≥ ${least.trim()}` : range;
};
/** A target framework as Rider says it: .NETStandard 2.0 for .NETStandard2.0, .NET 8.0 for net8.0. */
export const frameworkSaid = (framework: string): string => {
  if (!framework) {
    return 'Any framework';
  }
  const modern = /^net(\d+\.\d+.*)$/i.exec(framework)?.[1];
  return modern ? `.NET ${modern}` : framework.replace(/^(\.NET[A-Za-z]+)(\d)/, '$1 $2');
};
