/* What the page of the packages keeps: the lists, the search, and what is ticked. */
import {
  AGAIN_MS,
  type Chosen,
  type DetailsSize,
  type Look,
  NO_PROPS,
  type NetPackagesShown,
  type PackageRow,
  type ProjectRow,
  type Search,
  TYPE,
  detailsSize,
  lookOf,
  projectsBelow,
  same,
  updateOf,
  useSearch,
} from './packages-shared';
import { type Dispatch, type StateUpdater, useEffect, useMemo, useRef, useState } from 'preact/hooks';
import type { Item, ToolHost, ToolProblem } from '../../../../../../core/client/portal/tool/kit';
import { type DotnetRuns, useDotnet } from '../../../../../libraries/library-dotnet/0.0.1/client/public';
import {
  askAgain,
  briefOf,
  detailsOf,
  enter,
  isUnknown,
  leave,
  lookIn,
  lookUp,
  readRestored,
  restoredOf,
  said,
  watchLookups,
} from '../live';
import {
  type CentralPackage,
  type PackagesProps,
  centralOf,
  packageOf,
  readPackagesProps,
} from '../../../../../libraries/library-dotnet/0.0.1/public';
import {
  type KnownVersion,
  type RestoredProject,
  compareVersions,
  exactOf,
  knownOf,
  newerThan,
  newestOf,
  severityOf,
} from '../../format/nuget';

/** What the rest of it takes of this. */
export interface PackagesState {
  readonly host: ToolHost;
  readonly item: Item;
  readonly locked: boolean;
  readonly projects: ProjectRow[];
  readonly text: string;
  readonly setTicks: Dispatch<StateUpdater<ReadonlySet<string>>>;
  readonly setVersion: Dispatch<StateUpdater<string>>;
  readonly updates: PackageRow[];
  readonly ticks: ReadonlySet<string>;
  readonly props: PackagesProps;
  readonly look: Look;
  readonly runs: DotnetRuns;
  readonly addresses: string[];
  readonly setWrong: Dispatch<StateUpdater<readonly ToolProblem[]>>;
  readonly doc: { readonly text: string } | null;
  readonly list: 'Installed' | 'Discover';
  readonly kept: (more: Look) => void;
  readonly find: string;
  readonly setFind: Dispatch<StateUpdater<string>>;
  readonly scoped: ProjectRow | undefined;
  readonly prerelease: boolean;
  readonly size: DetailsSize;
  readonly installedRows: PackageRow[];
  readonly implicit: PackageRow[];
  readonly restored: RestoredProject[];
  readonly central: Array<{ row: PackageRow; one: CentralPackage }>;
  readonly search: Search;
  readonly picked: string;
  readonly pick: (name: string) => void;
  readonly chosen: Chosen | undefined;
  readonly own: CentralPackage | undefined;
  readonly names: string[];
  readonly lookAgain: () => void;
}

/** What the page of the packages keeps: the lists, the search, and what is ticked. */
export function usePackagesState(shown: NetPackagesShown): PackagesState {
  const { host, item, doc, locked } = shown;
  const [, tick] = useState(0);
  const [find, setFind] = useState('');
  const [picked, setPicked] = useState('');
  const [version, setVersion] = useState('');
  const [ticks, setTicks] = useState<ReadonlySet<string>>(new Set());
  const [wrong, setWrong] = useState<readonly ToolProblem[]>([]);
  const runs = useDotnet(host, item, TYPE);
  useEffect(
    () =>
      watchLookups(() => {
        tick(n => n + 1);
      }),
    [],
  );
  const again = useRef<() => void>(() => undefined);
  /* what nuget.org did not answer is asked again now and then while the page is open, so that its problem goes by itself
     once the connection is back */
  useEffect(() => {
    enter(item);
    const timer = setInterval(() => {
      again.current();
    }, AGAIN_MS);
    return () => {
      clearInterval(timer);
      leave(host, item);
    };
  }, [item.id]);
  const look = (host.shell.looked(lookOf(item)) as Look | undefined) ?? {};
  const kept = (more: Look): void => {
    host.shell.look(lookOf(item), { ...look, ...more });
    host.shell.redraw();
  };
  const text = doc?.text ?? '';
  const props = useMemo(() => (doc ? readPackagesProps(text) : NO_PROPS), [doc, text]);
  const size = detailsSize(host);
  const list = look.list ?? 'Installed';
  const prerelease = look.prerelease ?? false;
  const projects = projectsBelow(host, item);
  const addresses = projects.map(one => one.address);
  const search = useSearch(shown, list === 'Discover', find, prerelease);
  /* what the last restore brought along, read once and again whenever the projects are others */
  const everyAddress = addresses.join('\n');
  useEffect(() => {
    void readRestored(host, item, addresses);
  }, [item.id, everyAddress]);
  /* the scope: every project, or one of them */
  const scoped = projects.find(one => one.item.id === look.scope);
  const inScope = (one: CentralPackage): boolean =>
    !scoped || one.global || (!!scoped.read && !!packageOf(scoped.read, one.name));
  const matches = (name: string): boolean => name.toLowerCase().includes(find.trim().toLowerCase());
  const restored = restoredOf(item).filter(one => !scoped || one.path === scoped.address);
  const brought = new Map<string, { name: string; versions: Set<string>; requiredBy: Set<string> }>();
  for (const one of restored.flatMap(each => each.brought)) {
    if (!props.packages.some(central => same(central.name, one.id))) {
      const was = brought.get(one.id.toLowerCase()) ?? {
        name: one.id,
        versions: new Set<string>(),
        requiredBy: new Set<string>(),
      };
      was.versions.add(one.version);
      one.requiredBy.forEach(by => was.requiredBy.add(by));
      brought.set(one.id.toLowerCase(), was);
    }
  }
  const names = [...props.packages.map(one => one.name), ...[...brought.values()].map(one => one.name)];
  const everyName = names.join('\n');
  useEffect(() => {
    void lookUp(host, item, names);
  }, [item.id, everyName]);
  const rowOf = (name: string, version: string, newer: string | undefined, title: string): PackageRow => {
    const brief = briefOf(name);
    const known = knownOf(brief, version);
    return {
      name,
      version,
      icon: brief?.icon,
      newer,
      vulnerable: known?.vulnerable,
      deprecated: !!known?.deprecated,
      elsewhere: isUnknown(name),
      title,
    };
  };
  const central = props.packages.filter(inScope).map(one => ({
    row: rowOf(
      one.name,
      one.version,
      updateOf(props, one, prerelease),
      `${one.name} ${one.version}${one.condition ? ` where ${one.condition}` : ''}${one.global ? ', in every project' : ''}`,
    ),
    one,
  }));
  /* by name, or with those that ask for something first: a vulnerability, then a newer version */
  const weight = (row: PackageRow): number =>
    look.byName ? 0 : row.vulnerable !== undefined ? 2 + row.vulnerable : row.newer ? 1 : 0;
  const ordered = (rows: readonly PackageRow[]): PackageRow[] =>
    rows.filter(row => matches(row.name)).sort((a, b) => weight(b) - weight(a) || a.name.localeCompare(b.name));
  const installedRows = ordered(central.map(one => one.row));
  const updates = installedRows.filter(row => row.newer);
  const implicit = ordered(
    [...brought.values()].map(one => {
      const versions = [...one.versions].sort(compareVersions);
      const row = rowOf(
        one.name,
        versions.join('; '),
        newerThan(briefOf(one.name), versions.at(-1) ?? '', prerelease),
        `${one.name}, needed by ${[...one.requiredBy].join(', ')}`,
      );
      const known = versions.flatMap(version => knownOf(briefOf(one.name), version)?.vulnerable ?? []);
      return known.length ? { ...row, vulnerable: Math.max(...known) } : row;
    }),
  );
  /* a known vulnerability of a package that is installed or was brought along is a problem of the file, beside what the
     last restore found wrong */
  const unsafe = [
    ...props.packages.flatMap(one => {
      const known = knownOf(briefOf(one.name), one.version)?.vulnerable;
      return known === undefined ? [] : [{ name: one.name, version: one.version, known, by: '' }];
    }),
    ...[...brought.values()].flatMap(one =>
      [...one.versions].flatMap(version => {
        const known = knownOf(briefOf(one.name), version)?.vulnerable;
        return known === undefined
          ? []
          : [{ name: one.name, version, known, by: `, which ${[...one.requiredBy].join(', ')} needs,` }];
      }),
    ),
  ];
  const pick = (name: string): void => {
    setPicked(name);
    setVersion('');
  };
  useEffect(() => {
    host.problems.report(item, [
      ...unsafe.map((one): ToolProblem => ({
        severity: 'warning',
        message: `${one.name} ${one.version}${one.by} has a known vulnerability of ${severityOf(one.known)} severity.`,
        select: () => {
          host.shell.openDoc(item, 'designer');
          kept({ list: 'Installed' });
          pick(one.name);
        },
      })),
      ...wrong,
    ]);
  }, [item.id, JSON.stringify(unsafe), wrong]);
  /* the package that is chosen, and the version of it */
  const found = search.found.packages.find(one => same(one.id, picked));
  const own = centralOf(props, picked);
  const carried = brought.get(picked.toLowerCase());
  const brief = picked ? briefOf(picked) : undefined;
  const update = own ? updateOf(props, own, prerelease) : undefined;
  const holds = own?.version ?? (carried ? [...carried.versions].sort(compareVersions).at(-1) : undefined);
  const now = version || (update ?? holds ?? newestOf(brief, prerelease) ?? found?.version ?? '');
  const exact = exactOf(now);
  useEffect(() => {
    if (picked) {
      void lookUp(host, item, [picked]);
    }
  }, [picked]);
  useEffect(() => {
    if (picked && exact !== undefined && brief) {
      void lookIn(host, item, picked, exact);
    }
  }, [picked, exact, !!brief]);
  const lookAgain = (): void => {
    search.again();
    if (picked && exact !== undefined && brief) {
      void lookIn(host, item, picked, exact);
    } else {
      /* no details are wanted, so none are missing */
      said(host, item, 'details');
    }
  };
  again.current = () => {
    void askAgain(host, item);
    lookAgain();
  };
  const chosenOf = (): Chosen | undefined => {
    if (!picked || !(own ?? carried ?? found ?? brief)) {
      return undefined;
    }
    const isListed = (one: KnownVersion): boolean => !one.version.includes('-') || prerelease || one.version === now;
    const versions = (brief?.versions ?? []).filter(isListed);
    const order = own ? compareVersions(now, exactOf(own.version) ?? '') : 0;
    return {
      name: own?.name ?? brief?.id ?? found?.id ?? picked,
      central: own,
      brief,
      versions: versions.some(one => one.version === now) || !now ? versions : [{ version: now }, ...versions],
      version: now,
      details: exact === undefined ? undefined : detailsOf(picked, exact),
      uses: projects.map(project => {
        const reference = project.read ? packageOf(project.read, picked) : undefined;
        return {
          project,
          version: reference
            ? (reference.versionOverride ?? reference.version ?? own?.version ?? '')
            : own?.global
              ? own.version
              : undefined,
          own: !!(reference?.versionOverride ?? reference?.version),
        };
      }),
      change:
        !own || own.condition || order === 0 || exact === undefined ? undefined : order > 0 ? 'Upgrade' : 'Downgrade',
      family: own?.property
        ? props.packages.filter(one => one.property === own.property && !same(one.name, own.name)).map(one => one.name)
        : [],
      requiredBy: carried ? [...carried.requiredBy] : [],
    };
  };
  const chosen = chosenOf();
  return {
    host,
    item,
    locked,
    projects,
    text,
    setTicks,
    setVersion,
    updates,
    ticks,
    props,
    look,
    runs,
    addresses,
    setWrong,
    doc,
    list,
    kept,
    find,
    setFind,
    scoped,
    prerelease,
    size,
    installedRows,
    implicit,
    restored,
    central,
    search,
    picked,
    pick,
    chosen,
    own,
    names,
    lookAgain,
  };
}
