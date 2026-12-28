/* nuget.org as the service asks it, through ide-io's network alone (the hosts of tool.ts): the registration of a package,
   which holds every version of it with its dependencies, its deprecation and its known vulnerabilities
   (https://learn.microsoft.com/nuget/api/registration-base-url-resource), and the search
   (https://learn.microsoft.com/nuget/api/search-query-service-resource). What a package's registration says is kept for
   some minutes, so that its list, its details and its versions are one question. Only the id of a package, or what a
   person searches, leaves the computer. */
import {
  compareVersions,
  type FoundPackage,
  type KnownVersion,
  type PackageBrief,
  type PackageDetails,
  type SearchFound,
} from '../../format/nuget';

/** What asks an address, as ide-io's network does for the tool. */
export type Ask = (address: string, init?: RequestInit) => Promise<Response>;

const REGISTRATION = 'https://api.nuget.org/v3/registration5-gz-semver2';
const SEARCH = ['https://azuresearch-usnc.nuget.org/query', 'https://azuresearch-ussc.nuget.org/query'] as const;
const ICONS = 'https://api.nuget.org/';
/* how long what a registration says is kept, and how many packages are */
const KEPT_MS = 10 * 60_000;
const MOST_KEPT = 1000;
/* how many packages are asked at once, how long one answer may take, and how many results a search answers */
const AT_ONCE = 8;
const ANSWER_MS = 20_000;
const PAGE = 30;

/* the parts of nuget.org's JSON that are read; every one may be absent */
interface Entry {
  readonly id?: string;
  readonly version?: string;
  readonly listed?: boolean;
  readonly authors?: string | readonly string[];
  readonly description?: string;
  readonly iconUrl?: string;
  readonly licenseExpression?: string;
  readonly licenseUrl?: string;
  readonly projectUrl?: string;
  readonly published?: string;
  readonly tags?: string | readonly string[];
  readonly dependencyGroups?: ReadonlyArray<{
    readonly targetFramework?: string;
    readonly dependencies?: ReadonlyArray<{ readonly id?: string; readonly range?: string }>;
  }>;
  readonly vulnerabilities?: ReadonlyArray<{ readonly advisoryUrl?: string; readonly severity?: string }>;
  readonly deprecation?: {
    readonly message?: string;
    readonly reasons?: readonly string[];
    readonly alternatePackage?: { readonly id?: string };
  };
}
interface Page {
  readonly '@id'?: string;
  readonly items?: ReadonlyArray<{ readonly catalogEntry?: Entry }>;
}
interface SearchAnswer {
  readonly totalHits?: number;
  readonly data?: ReadonlyArray<Entry & { readonly totalDownloads?: number; readonly verified?: boolean }>;
}

/* how long until an address that could not be reached is asked once more */
const AGAIN_MS = 500;
/* why an address could not be reached: fetch itself says only that it failed, and keeps the reason behind it */
function whyOf(error: unknown): string {
  const { cause } = error as { readonly cause?: unknown };
  const reason: unknown = cause instanceof AggregateError ? (cause.errors[0] ?? cause) : cause;
  const said = reason instanceof Error && reason.message ? reason : error;
  return (said instanceof Error ? said.message : String(said)).replace(/\.$/, '');
}
/* asks an address, and once more where the connection failed, as it does for a moment on a computer that wakes up; one
   that took too long is not waited for twice */
async function reached(ask: Ask, address: string): Promise<Response> {
  const once = (): Promise<Response> => ask(address, { signal: AbortSignal.timeout(ANSWER_MS) });
  try {
    return await once();
  } catch (error) {
    if (!(error instanceof TypeError)) {
      throw error;
    }
    await new Promise(waited => setTimeout(waited, AGAIN_MS));
    return once();
  }
}

const answerOf = async <T>(ask: Ask, address: string): Promise<T | undefined> => {
  let answer: Response;
  try {
    answer = await reached(ask, address);
  } catch (error) {
    throw new Error(
      `nuget.org cannot be reached: ${whyOf(error)}. Check the connection of this computer, then press Refresh.`,
      { cause: error },
    );
  }
  if (answer.status === 404) {
    return undefined;
  }
  if (!answer.ok) {
    throw new Error(`nuget.org answered ${answer.status}. Press Refresh to ask again.`);
  }
  return (await answer.json()) as T;
};

const kept = new Map<string, { readonly at: number; readonly entries: Promise<readonly Entry[] | undefined> }>();
const asked = async (ask: Ask, id: string): Promise<readonly Entry[] | undefined> => {
  const index = await answerOf<{ readonly items?: readonly Page[] }>(
    ask,
    `${REGISTRATION}/${encodeURIComponent(id.toLowerCase())}/index.json`,
  );
  if (!index) {
    return undefined;
  }
  /* a package of many versions has them on pages of their own */
  const pages = await Promise.all(
    (index.items ?? []).map(page =>
      page.items || !page['@id']?.startsWith(ICONS) ? Promise.resolve(page) : answerOf<Page>(ask, page['@id']),
    ),
  );
  return pages
    .flatMap(page => page?.items ?? [])
    .flatMap(one => (one.catalogEntry?.version ? [one.catalogEntry] : []))
    .sort((a, b) => compareVersions(b.version ?? '', a.version ?? ''));
};
/** Every version nuget.org has of a package, the newest first; nothing where it has no such package. */
export function versionsOf(ask: Ask, id: string, fresh = false): Promise<readonly Entry[] | undefined> {
  const key = id.toLowerCase();
  const was = kept.get(key);
  if (was && !fresh && Date.now() - was.at < KEPT_MS) {
    return was.entries;
  }
  const entries = asked(ask, id);
  kept.delete(key);
  kept.set(key, { at: Date.now(), entries });
  /* what failed is asked again the next time */
  entries.catch(() => {
    if (kept.get(key)?.entries === entries) {
      kept.delete(key);
    }
  });
  const oldest = kept.size > MOST_KEPT ? kept.keys().next().value : undefined;
  if (oldest !== undefined) {
    kept.delete(oldest);
  }
  return entries;
}
/** Forgets what was kept, as a test does between its answers. */
export const forgetKept = (): void => {
  kept.clear();
};

/* an icon is shown only where nuget.org serves it itself, so that no other site learns what a project uses */
const iconOf = (entry: Entry | undefined): { icon?: string } =>
  entry?.iconUrl?.startsWith(ICONS) ? { icon: entry.iconUrl } : {};
const httpsOf = (address: string | undefined): string | undefined =>
  address && /^https?:\/\//i.test(address) ? address.replace(/^http:/i, 'https:') : undefined;
const listOf = (value: string | readonly string[] | undefined): readonly string[] =>
  typeof value === 'string' ? value.split(/[ ,;]+/).filter(Boolean) : (value ?? []);
const saidOf = (value: string | readonly string[] | undefined): string =>
  typeof value === 'string' ? value : (value ?? []).join(', ');
const vulnerabilitiesOf = (entry: Entry): PackageDetails['vulnerabilities'] =>
  (entry.vulnerabilities ?? []).map(one => ({
    severity: Number(one.severity ?? 0),
    url: httpsOf(one.advisoryUrl) ?? '',
  }));

const briefOf = (id: string, entries: readonly Entry[]): PackageBrief => {
  const versions = entries
    .filter(one => one.listed !== false)
    .map((one): KnownVersion => {
      const found = vulnerabilitiesOf(one);
      return {
        version: (one.version ?? '').replace(/\+.*/, ''),
        ...(found.length ? { vulnerable: Math.max(...found.map(each => each.severity)) } : {}),
        ...(one.deprecation ? { deprecated: true } : {}),
      };
    });
  return { id: entries[0]?.id ?? id, ...iconOf(entries[0]), versions };
};
/** What nuget.org says of several packages, and which of them it has not. */
export async function briefsOf(
  ask: Ask,
  ids: readonly string[],
  fresh = false,
): Promise<{ packages: PackageBrief[]; unknown: string[] }> {
  const packages: PackageBrief[] = [];
  const unknown: string[] = [];
  for (let at = 0; at < ids.length; at += AT_ONCE) {
    const some = ids.slice(at, at + AT_ONCE);
    const answers = await Promise.all(some.map(id => versionsOf(ask, id, fresh)));
    some.forEach((id, place) => {
      const entries = answers[place];
      if (entries) {
        packages.push(briefOf(id, entries));
      } else {
        unknown.push(id);
      }
    });
  }
  return { packages, unknown };
}

const deprecationOf = (entry: Entry): string | undefined => {
  const said = entry.deprecation;
  if (!said) {
    return undefined;
  }
  const why = said.message?.trim() ?? `It is deprecated${said.reasons?.length ? ` (${said.reasons.join(', ')})` : ''}.`;
  return said.alternatePackage?.id ? `${why} Use ${said.alternatePackage.id} instead.` : why;
};
/** What nuget.org says of one version of a package. */
export async function detailsOf(ask: Ask, id: string, version: string): Promise<PackageDetails | undefined> {
  const entry = (await versionsOf(ask, id))?.find(one => compareVersions(one.version ?? '', version) === 0);
  if (!entry) {
    return undefined;
  }
  const licenseUrl = httpsOf(entry.licenseUrl);
  const projectUrl = httpsOf(entry.projectUrl);
  const deprecation = deprecationOf(entry);
  return {
    id: entry.id ?? id,
    version: (entry.version ?? version).replace(/\+.*/, ''),
    ...iconOf(entry),
    authors: saidOf(entry.authors),
    description: entry.description ?? '',
    license: entry.licenseExpression ?? '',
    ...(licenseUrl ? { licenseUrl } : {}),
    ...(projectUrl ? { projectUrl } : {}),
    ...(entry.published ? { published: entry.published } : {}),
    tags: listOf(entry.tags),
    frameworks: (entry.dependencyGroups ?? []).map(group => ({
      framework: group.targetFramework ?? '',
      dependencies: (group.dependencies ?? []).flatMap(one => (one.id ? [{ id: one.id, range: one.range ?? '' }] : [])),
    })),
    vulnerabilities: vulnerabilitiesOf(entry),
    ...(deprecation ? { deprecation } : {}),
  };
}

/** The packages a search finds on nuget.org, the most used first, as it orders them itself. */
export async function searched(ask: Ask, text: string, prerelease: boolean, skip: number): Promise<SearchFound> {
  const query = new URLSearchParams({
    q: text,
    prerelease: String(prerelease),
    skip: String(skip),
    take: String(PAGE),
    semVerLevel: '2.0.0',
  });
  let refused: unknown;
  /* the second address answers where the first does not */
  for (const address of SEARCH) {
    try {
      const answer = await answerOf<SearchAnswer>(ask, `${address}?${query.toString()}`);
      const packages = (answer?.data ?? []).flatMap((one): FoundPackage[] =>
        one.id && one.version
          ? [
              {
                id: one.id,
                version: one.version.replace(/\+.*/, ''),
                ...iconOf(one),
                authors: saidOf(one.authors),
                description: one.description ?? '',
                downloads: one.totalDownloads ?? 0,
                verified: one.verified ?? false,
              },
            ]
          : [],
      );
      return { total: answer?.totalHits ?? packages.length, packages };
    } catch (error) {
      refused = error;
    }
  }
  throw refused;
}
