/* What nuget.org and the last restore say of packages, in words for the agent. */
import {
  compareVersions,
  isPrerelease,
  severityOf,
  type PackageDetails,
  type PackagesFound,
  type RestoredProject,
  type SearchFound,
} from '../../format/nuget';

/* the most vulnerable versions of a package, and packages brought along, that are named */
const MOST_NAMED = 10;
const MOST_BROUGHT = 200;
const named = (all: readonly string[], most: number): string =>
  all.slice(0, most).join(', ') + (all.length > most ? ` and ${all.length - most} more` : '');

/** What looking packages up came to: the newest versions of each, and the versions that are not safe. */
export function lookedUpSaid({ packages, unknown, offline }: PackagesFound): string {
  if (offline) {
    return offline;
  }
  const lines = packages.map(({ id, versions }) => {
    const newest = versions.find(one => !isPrerelease(one.version));
    const early = versions.find(one => isPrerelease(one.version));
    const bad = versions.flatMap(one =>
      one.vulnerable === undefined ? [] : [`${one.version} (${severityOf(one.vulnerable)})`],
    );
    return [
      `- ${id}: ${newest ? newest.version : 'no release yet'}${newest?.deprecated ? ', deprecated' : ''}`,
      early && (!newest || compareVersions(early.version, newest.version) > 0) ? `; prerelease ${early.version}` : '',
      bad.length ? `; known vulnerabilities in ${named(bad, MOST_NAMED)}` : '',
    ].join('');
  });
  return [...lines, unknown.length ? `nuget.org has no package called ${unknown.join(', ')}.` : '']
    .filter(Boolean)
    .join('\n');
}

/** One version of a package: who made it, what it needs, and what is wrong with it. */
export function detailsSaid(details: PackageDetails | null): string {
  if (!details) {
    return 'nuget.org has no such version of that package.';
  }
  const { id, version, authors, description, license, projectUrl, published, frameworks, vulnerabilities } = details;
  return [
    `${id} ${version}, by ${authors || 'an unknown author'}${published ? `, published ${published.slice(0, 10)}` : ''}. License: ${license || 'not said'}.${projectUrl ? ` ${projectUrl}` : ''}`,
    description,
    ...frameworks.map(
      one =>
        `For ${one.framework}: ${one.dependencies.map(each => `${each.id} ${each.range}`).join(', ') || 'needs no other package'}.`,
    ),
    details.deprecation ? `Deprecated: ${details.deprecation}` : '',
    ...vulnerabilities.map(one => `A known vulnerability of ${severityOf(one.severity)} severity: ${one.url}`),
  ]
    .filter(Boolean)
    .join('\n');
}

/** What a search found, a line for each package. */
export const searchedSaid = ({ total, packages }: SearchFound): string =>
  packages.length
    ? [
        `${total} found, ${packages.length} of them:`,
        ...packages.map(
          one =>
            `- ${one.id} ${one.version}, by ${one.authors}${one.verified ? ' (verified)' : ''}, ${one.downloads} downloads: ${one.description.replace(/\s+/g, ' ').slice(0, 200)}`,
        ),
      ].join('\n')
    : 'Nothing was found.';

/** What the last restore of each project brought along, and what needs it. */
export const broughtSaid = (projects: readonly RestoredProject[]): string =>
  projects
    .map(({ path, restored, brought }) =>
      !restored
        ? `${path} was not restored yet.`
        : brought.length
          ? [
              `${path}:`,
              ...brought
                .slice(0, MOST_BROUGHT)
                .map(one => `- ${one.id} ${one.version}, needed by ${named(one.requiredBy, MOST_NAMED)}`),
              brought.length > MOST_BROUGHT ? `... and ${brought.length - MOST_BROUGHT} more.` : '',
            ]
              .filter(Boolean)
              .join('\n')
          : `${path}: the restore brought no other packages along.`,
    )
    .join('\n');
