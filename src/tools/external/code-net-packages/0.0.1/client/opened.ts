/* Designer: the packages of a Directory.Packages.props as Rider's NuGet window shows those of a solution (Peter,
   2026-12-21). It is a list and, beside it or below it, the package that is
   chosen:

   - Installed: Packages to Update (each with a box, and Update for those ticked), Installed Packages, and Implicitly
     Installed Packages, those the last restore brought along because another needs them, each section folded by its
     head; and Discover: the packages of nuget.org a search finds;
   - the details: the versions of the package, a plus that adds it, an arrow that gives it the version chosen and a bin
     that takes it out everywhere, what it says of itself, its frameworks and dependencies, its known vulnerabilities,
     and the projects below the file, each with a plus or a bin.

   The bar at the left restores the packages, reads everything again, puts the details beside or below the list, updates
   every package and sorts the list. A search narrows the list, a scope shows one project's packages, and Prerelease
   counts prereleases as newer.

   Every change is made in the text of the file, and of the projects where they change with it, by a splice of
   library-dotnet, one step of Undo (operations.ts). What nuget.org says is asked through the tool's service (live.ts); a
   known vulnerability, what a restore finds wrong, and why nuget.org cannot be reached for as long as it cannot, are
   listed in the Problems. How a person looks at the list is
   this browser's. */
import { h, type VNode } from 'preact';
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import {
  clamp,
  follow,
  toolBy,
  type Item,
  type Shown,
  type Tool,
  type ToolHost,
  type ToolProblem,
} from '../../../../../core/client/portal/tool/kit';
import {
  addCentralPackage,
  centralOf,
  PACKAGES_PROPS,
  packageOf,
  readCsproj,
  readPackagesProps,
  setCentralVersion,
  setManaged,
  type CentralPackage,
  type MsProject,
  type PackagesProps,
} from '../../../../libraries/library-dotnet/0.0.1/public';
import { useDotnet, type DotnetRuns } from '../../../../libraries/library-dotnet/0.0.1/client/public';
import { kind as projectKind } from '../../../code-net-project/0.0.1/public';
import { kind } from '../tool';
import type { PropsBox } from '../document';
import { newEmptyFile } from '../disk/starter';
import {
  compareVersions,
  exactOf,
  knownOf,
  newerThan,
  newestOf,
  severityOf,
  type FoundPackage,
  type KnownVersion,
  type PackageBrief,
  type PackageDetails,
  type SearchFound,
} from '../format/nuget';
import { centralised, installed, ownVersions, removed, uninstalled, versioned, type Texts } from './operations';
import {
  askAgain,
  briefOf,
  detailsOf,
  enter,
  forgetDetails,
  isLooking,
  isUnanswered,
  isUnknown,
  leave,
  lookIn,
  lookUp,
  offlineWhy,
  readRestored,
  restoredOf,
  said,
  watchLookups,
} from './live';

/** The type the service of the tool is called by. */
export const TYPE = `adp/${kind.called}`;
/** The lists of the designer. */
export const LISTS = ['Installed', 'Discover'] as const;
export type List = (typeof LISTS)[number];
/** The sections of the installed packages. */
export type Section = 'update' | 'installed' | 'implicit';

/** A project below the file. */
export interface ProjectRow {
  readonly item: Item;
  readonly address: string;
  /* nothing while its file is on its way */
  readonly text: string | undefined;
  readonly read: MsProject | undefined;
  /* why it cannot be changed, or nothing */
  readonly locked: string | null;
}
/** A package of the list. */
export interface PackageRow {
  readonly name: string;
  readonly version: string;
  readonly icon: string | undefined;
  /* the version that is newer, where there is one */
  readonly newer: string | undefined;
  readonly vulnerable: number | undefined;
  readonly deprecated: boolean;
  /* where nuget.org has no such package, as one of a feed of a company's own */
  readonly elsewhere: boolean;
  /* said of it beside its name, as the packages that need it */
  readonly title: string;
}
/** A project as the details show it for the package that is chosen. */
export interface UseRow {
  readonly project: ProjectRow;
  /* the version it takes; nothing where it does not reference the package */
  readonly version: string | undefined;
  readonly own: boolean;
}
/** The package that is chosen. */
export interface Chosen {
  readonly name: string;
  readonly central: CentralPackage | undefined;
  readonly brief: PackageBrief | undefined;
  readonly versions: readonly KnownVersion[];
  /* the version that is chosen in the list of its versions */
  readonly version: string;
  readonly details: PackageDetails | undefined;
  readonly uses: readonly UseRow[];
  /* what the arrow does with the version chosen: nothing where it is the one that holds */
  readonly change: 'Upgrade' | 'Downgrade' | undefined;
  /* the other packages of the file whose version is the same property */
  readonly family: readonly string[];
  readonly requiredBy: readonly string[];
}

export type NetPackagesShown = Shown<PropsBox>;

/** What the template draws. */
export interface NetPackagesView {
  readonly ready: boolean;
  readonly unreadable: string | null;
  readonly locked: boolean;
  readonly list: List;
  chooseList: (list: List) => void;
  /* the ways the list is looked at */
  readonly find: string;
  setFind: (find: string) => void;
  readonly scope: string;
  readonly scopes: ReadonlyArray<{ readonly id: string; readonly label: string }>;
  chooseScope: (scope: string) => void;
  readonly scopeName: string;
  readonly prerelease: boolean;
  togglePrerelease: () => void;
  readonly below: boolean;
  togglePlace: () => void;
  /** The room a person gave the details, as the custom properties the page reads; none where they gave none. */
  readonly sized: Readonly<Record<string, string>>;
  /** Follows the sash between the list and the details. */
  resize: (event: PointerEvent) => void;
  readonly byName: boolean;
  toggleSort: () => void;
  isFolded: (section: Section) => boolean;
  toggleFold: (section: Section) => void;
  /* the installed packages */
  readonly updates: readonly PackageRow[];
  readonly installed: readonly PackageRow[];
  readonly implicit: readonly PackageRow[];
  readonly restored: boolean;
  readonly total: number;
  isTicked: (name: string) => boolean;
  tick: (name: string) => void;
  tickAll: () => void;
  readonly ticked: number;
  updateTicked: () => void;
  updateAll: () => void;
  /* what a search found */
  readonly found: readonly FoundPackage[];
  readonly foundTotal: number;
  readonly searching: boolean;
  more: () => void;
  isInstalled: (name: string) => boolean;
  /* the package that is chosen */
  readonly picked: string;
  pick: (name: string) => void;
  readonly chosen: Chosen | undefined;
  chooseVersion: (version: string) => void;
  add: () => void;
  change: () => void;
  remove: () => void;
  install: (project: ProjectRow) => void;
  uninstall: (project: ProjectRow) => void;
  openProject: (project: ProjectRow) => void;
  /* what the file needs before its versions hold */
  readonly off: boolean;
  turnOn: () => void;
  readonly own: { readonly packages: number; readonly projects: number };
  moveHere: () => void;
  readonly offline: string | undefined;
  readonly looking: boolean;
  /* restoring and reading again */
  readonly runs: DotnetRuns;
  restore: () => void;
  refresh: () => void;
}

/* the name under which this browser keeps how a person looks at a file's packages */
const lookOf = (item: Item): string => `netpkgs:${item.id}`;
interface Look {
  readonly list?: List;
  readonly scope?: string;
  readonly prerelease?: boolean;
  readonly below?: boolean;
  readonly byName?: boolean;
  readonly folded?: readonly Section[];
}

/* how much room the details have, as their sash was last dragged to in this browser, for every file of packages: how
   wide they are beside the list, and how high below it */
const DETAILS_SIZE = 'netpkgs-details';
interface DetailsSize {
  readonly wide?: number;
  readonly high?: number;
}
const LEAST = 160;
const detailsSize = (host: ToolHost): DetailsSize => (host.shell.looked(DETAILS_SIZE) as DetailsSize | undefined) ?? {};
/* The sash between the list and the details is followed until it is let go, and the room it leaves the details is
   kept. Which way it goes is read from the page as it is drawn, since a narrow document area puts the details below
   the list too. */
function resized(event: PointerEvent, host: ToolHost): void {
  const bar = event.currentTarget as HTMLElement;
  const box = bar.parentElement;
  const details = bar.nextElementSibling;
  if (!(box instanceof HTMLElement) || !(details instanceof HTMLElement)) {
    return;
  }
  const below = getComputedStyle(box).flexDirection === 'column';
  const from = below ? details.offsetHeight : details.offsetWidth;
  const most = Math.max(LEAST, (below ? box.offsetHeight : box.offsetWidth) - LEAST);
  let size = from;
  follow(event, bar, {
    move: (dx, dy) => {
      size = clamp(from - (below ? dy : dx), LEAST, most);
      box.style.setProperty(below ? '--np-high' : '--np-wide', `${size}px`);
    },
    up: () => {
      host.shell.look(DETAILS_SIZE, { ...detailsSize(host), [below ? 'high' : 'wide']: size });
    },
  });
}

const NO_PROPS = readPackagesProps('<Project />');
const same = (a: string, b: string): boolean => a.toLowerCase() === b.toLowerCase();
/* how long a person stops typing before their search is asked */
const TYPED_MS = 300;
/* how often what nuget.org did not answer is asked again */
const AGAIN_MS = 30_000;

/** The projects whose versions a file says: those at or below its folder, but for those a nearer file says them for. */
export function projectsBelow(host: NetPackagesShown['host'], item: Item): ProjectRow[] {
  const nearer = host.hierarchy
    .ofKind(kind.name)
    .filter(one => one.id !== item.id)
    .map(one => host.hierarchy.addressOf(item, one).replace(/(?<![^/])[^/]*$/, ''))
    .filter(folder => folder && !folder.startsWith('../'));
  return host.hierarchy
    .ofKind(projectKind.name)
    .map(one => ({ one, address: host.hierarchy.addressOf(item, one) }))
    .filter(
      ({ address }) => address && !address.startsWith('../') && !nearer.some(folder => address.startsWith(folder)),
    )
    .map(({ one, address }): ProjectRow => {
      const read = host.hierarchy.doc<unknown>(one);
      const text = typeof read === 'string' ? read : undefined;
      return {
        item: one,
        address,
        text,
        read: text === undefined ? undefined : readCsproj(text),
        locked: host.hierarchy.lockedWhy(one) ?? host.hierarchy.unwritable(one),
      };
    })
    .sort((a, b) => a.item.name.localeCompare(b.item.name));
}

/* the version an update gives a package of the file: the newest, or, where its version is a property others share, the
   newest every one of them has, so that no package is given a version it does not have */
function updateOf(props: PackagesProps, one: CentralPackage, prerelease: boolean): string | undefined {
  if (one.condition) {
    return undefined;
  }
  const family = one.property
    ? props.packages.filter(other => other.property === one.property && !same(other.name, one.name))
    : [];
  return newerThan(briefOf(one.name), one.version, prerelease, version =>
    family.every(other => !!knownOf(briefOf(other.name), version)),
  );
}

/* the packages a search finds, asked once a person stops typing; more adds the next ones */
function useSearch(shown: NetPackagesShown, on: boolean, find: string, prerelease: boolean) {
  const { host, item } = shown;
  const [found, setFound] = useState<SearchFound & { readonly of: string }>({ of: '', total: 0, packages: [] });
  const [searching, setSearching] = useState(false);
  const question = `${prerelease ? 'early' : ''}|${find.trim()}`;
  const ask = async (skip: number, isStill: () => boolean): Promise<void> => {
    setSearching(true);
    try {
      const answer = await host.service.call<SearchFound>(item, 'search', { text: find.trim(), prerelease, skip });
      if (isStill()) {
        said(host, item, 'search');
        setFound(was => ({
          of: question,
          total: answer.total,
          packages: skip ? [...was.packages, ...answer.packages] : answer.packages,
        }));
      }
    } catch (error) {
      if (isStill()) {
        /* what was found before stays where only the next ones could not be read */
        setFound(was => (skip ? was : { of: question, total: 0, packages: [] }));
        said(host, item, 'search', error instanceof Error ? error.message : String(error));
      }
    }
    if (isStill()) {
      setSearching(false);
    }
  };
  useEffect(() => {
    if (!on || found.of === question || offlineWhy() !== undefined) {
      return undefined;
    }
    let isAsked = true;
    const timer = setTimeout(() => void ask(0, () => isAsked), TYPED_MS);
    return () => {
      isAsked = false;
      clearTimeout(timer);
    };
  }, [on, question]);
  return {
    found,
    searching,
    more: () => void ask(found.packages.length, () => true),
    /* asks a search that is unanswered again, also while the installed packages are listed */
    again: () => {
      if (isUnanswered(item, 'search')) {
        void ask(found.of === question ? found.packages.length : 0, () => true);
      }
    },
  };
}

/** Works out what the template draws of the packages of a file. */
export function useNetPackages(shown: NetPackagesShown): NetPackagesView {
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

  /* the changes, each one step of Undo over every file it touches */
  const failed = (error: unknown): void => {
    host.problems.failed(item, error instanceof Error ? error.message : String(error));
  };
  const edit = (label: string, by: (texts: Texts) => Texts): void => {
    if (locked) {
      return;
    }
    const readable = projects.filter(one => one.text !== undefined);
    const made = () => {
      const current = (one: Item, else_: string): string => {
        const read = host.hierarchy.doc<unknown>(one);
        return typeof read === 'string' ? read : else_;
      };
      const was: Texts = {
        props: current(item, text),
        projects: readable.map(one => current(one.item, one.text ?? '')),
      };
      try {
        const next = by(was);
        const writes = [
          ...(next.props === was.props ? [] : [{ item, doc: next.props, from: was.props }]),
          ...readable.flatMap((one, at) =>
            next.projects[at] === was.projects[at]
              ? []
              : [{ item: one.item, doc: next.projects[at], from: was.projects[at] }],
          ),
        ];
        return writes.length ? writes : undefined;
      } catch (error) {
        failed(error);
        return undefined;
      }
    };
    void host.shell.editSeveral(made, label).catch(failed);
  };
  const editProps = (label: string, by: (props: string) => string): void => {
    edit(label, texts => ({ ...texts, props: by(texts.props) }));
  };
  const placeOf = (project: ProjectRow): number =>
    projects.filter(one => one.text !== undefined).findIndex(one => one.item.id === project.item.id);
  const updateThese = (rows: readonly PackageRow[]): void => {
    const newer = rows.flatMap(row => (row.newer ? [{ name: row.name, version: row.newer }] : []));
    if (newer.length) {
      editProps(newer.length === 1 ? `Update ${newer[0]?.name ?? ''}` : `Update ${newer.length} packages`, was =>
        newer.reduce((now, one) => setCentralVersion(now, one.name, one.version), was),
      );
      setTicks(new Set());
      setVersion('');
    }
  };
  const ticked = updates.filter(row => ticks.has(row.name.toLowerCase()));
  const readTexts = projects.flatMap(one => (one.text === undefined ? [] : [one.text]));
  const ownSaid = props.managed === true ? ownVersions(readTexts) : [];
  const folded = look.folded ?? [];
  const showRestored = async (force: boolean): Promise<void> => {
    const problems = await runs.restore(addresses, force);
    if (problems) {
      setWrong(problems);
    }
    await readRestored(host, item, addresses);
  };

  return {
    ready: !!doc,
    unreadable:
      doc && props.document.root?.local !== 'Project'
        ? (props.findings[0]?.message ?? `The file is no ${PACKAGES_PROPS}.`)
        : null,
    locked,
    list,
    chooseList: next => {
      kept({ list: next });
    },
    find,
    setFind,
    scope: scoped?.item.id ?? '',
    scopes: [{ id: '', label: 'Solution' }, ...projects.map(one => ({ id: one.item.id, label: one.item.name }))],
    chooseScope: scope => {
      kept({ scope });
    },
    scopeName: scoped?.item.name ?? 'Solution',
    prerelease,
    togglePrerelease: () => {
      kept({ prerelease: !prerelease });
      setVersion('');
    },
    below: look.below ?? false,
    togglePlace: () => {
      kept({ below: !look.below });
    },
    sized: {
      ...(size.wide ? { '--np-wide': `${size.wide}px` } : {}),
      ...(size.high ? { '--np-high': `${size.high}px` } : {}),
    },
    resize: event => {
      resized(event, host);
    },
    byName: look.byName ?? false,
    toggleSort: () => {
      kept({ byName: !look.byName });
    },
    isFolded: section => folded.includes(section),
    toggleFold: section => {
      kept({ folded: folded.includes(section) ? folded.filter(one => one !== section) : [...folded, section] });
    },
    updates,
    installed: installedRows,
    implicit,
    restored: restored.some(one => one.restored),
    total: props.packages.length,
    isTicked: name => ticks.has(name.toLowerCase()),
    tick: name => {
      const key = name.toLowerCase();
      setTicks(was => new Set(was.has(key) ? [...was].filter(one => one !== key) : [...was, key]));
    },
    tickAll: () => {
      setTicks(ticked.length === updates.length ? new Set() : new Set(updates.map(row => row.name.toLowerCase())));
    },
    ticked: ticked.length,
    updateTicked: () => {
      updateThese(ticked);
    },
    updateAll: () => {
      updateThese(central.map(one => one.row));
    },
    found: search.found.packages,
    foundTotal: search.found.total,
    searching: search.searching,
    more: search.more,
    isInstalled: name => !!centralOf(props, name),
    picked,
    pick,
    chosen,
    chooseVersion: setVersion,
    add: () => {
      if (chosen && !own) {
        editProps(`Add ${chosen.name}`, was => addCentralPackage(was, chosen.name, chosen.version));
        setVersion('');
      }
    },
    change: () => {
      if (chosen?.change) {
        editProps(`${chosen.change} ${chosen.name}`, was => versioned(was, chosen.name, chosen.version));
        setVersion('');
      }
    },
    remove: () => {
      if (chosen && own) {
        edit(`Remove ${chosen.name}`, texts => removed(texts, chosen.name));
      }
    },
    install: project => {
      const at = placeOf(project);
      if (chosen && at >= 0) {
        edit(`Add ${chosen.name} to ${project.item.name}`, texts => installed(texts, at, chosen.name, chosen.version));
        setVersion('');
      }
    },
    uninstall: project => {
      const at = placeOf(project);
      if (chosen && at >= 0) {
        edit(`Remove ${chosen.name} from ${project.item.name}`, texts => uninstalled(texts, at, chosen.name));
      }
    },
    openProject: project => {
      host.shell.openDoc(project.item);
    },
    off: !!doc && props.document.root?.local === 'Project' && props.managed !== true,
    turnOn: () => {
      editProps('Turn central package management on', was => setManaged(was, true));
    },
    own: {
      packages: new Set(ownSaid.map(one => one.name.toLowerCase())).size,
      projects: new Set(ownSaid.map(one => one.at)).size,
    },
    moveHere: () => {
      edit('Move the versions to Directory.Packages.props', centralised);
    },
    offline: offlineWhy(),
    looking: isLooking(),
    runs,
    restore: () => void showRestored(false),
    refresh: () => {
      forgetDetails();
      void lookUp(host, item, names, true);
      lookAgain();
      void readRestored(host, item, addresses);
    },
  };
}

/** How often a package was downloaded, as nuget.org says it: 6.4B, 12.3M, 45K. */
export const countSaid = (count: number): string => {
  for (const [least, letter] of [
    [1e9, 'B'],
    [1e6, 'M'],
    [1e3, 'K'],
  ] as const) {
    if (count >= least) {
      return `${(count / least).toFixed(count / least < 10 ? 1 : 0)}${letter}`;
    }
  }
  return String(count);
};

/** Whether the picture of a package could not be read, so that the box of every package shows in its place. */
export function usePicture(address: string | undefined): { shows: boolean; failed: () => void } {
  const [broken, setBroken] = useState<string | undefined>();
  return {
    shows: address !== undefined && broken !== address,
    failed: () => {
      setBroken(address);
    },
  };
}

/* the tool, drawn with the component of its template (opened.tsx), which hands it in */
export const viewWith = ({ NetPackages }: { NetPackages: (props: NetPackagesShown) => VNode }): Tool =>
  toolBy(host =>
    host.shell.editor<PropsBox>({
      text: true,
      View: given => h(NetPackages, given) as VNode,
      empty: () => ({ text: newEmptyFile() }),
      sheet: () => null,
      onto: 'the packages',
    }),
  );
