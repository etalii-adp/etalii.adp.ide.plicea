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
import { useState } from 'preact/hooks';
import { clamp, follow, toolBy, type Tool, type ToolHost } from '../../../../../core/client/portal/tool/kit';
import {
  addCentralPackage,
  centralOf,
  PACKAGES_PROPS,
  setManaged,
} from '../../../../libraries/library-dotnet/0.0.1/public';
import type { DotnetRuns } from '../../../../libraries/library-dotnet/0.0.1/client/public';
import type { PropsBox } from '../document';
import { newEmptyFile } from '../disk/starter';
import type { FoundPackage } from '../format/nuget';
import { centralised, installed, removed, uninstalled, versioned } from './operations';
import { forgetDetails, isLooking, lookUp, offlineWhy, readRestored } from './live';
import { usePackagesState } from './opened/packages-state';
import { makePackagesEdits } from './opened/packages-edits';
import {
  type List,
  type Section,
  detailsSize,
  DETAILS_SIZE,
  type NetPackagesShown,
  type ProjectRow,
  type PackageRow,
  type Chosen,
} from './opened/packages-shared';
export {
  TYPE,
  type List,
  LISTS,
  type Section,
  projectsBelow,
  type NetPackagesShown,
  type ProjectRow,
  type PackageRow,
  type Chosen,
  type UseRow,
} from './opened/packages-shared';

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

const LEAST = 160;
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

/** Works out what the template draws of the packages of a file. */
export function useNetPackages(shown: NetPackagesShown): NetPackagesView {
  const packagesState = usePackagesState(shown);
  const {
    host,
    item,
    locked,
    projects,
    setTicks,
    setVersion,
    updates,
    ticks,
    props,
    look,
    runs,
    addresses,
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
  } = packagesState;
  const { folded, ticked, updateThese, editProps, edit, placeOf, ownSaid, showRestored } =
    makePackagesEdits(packagesState);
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
