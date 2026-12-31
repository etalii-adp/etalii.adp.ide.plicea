/* What the parts of the page of the packages share. */
import { kind } from '../../tool';
import type { Item, Shown, ToolHost } from '../../../../../../core/client/portal/tool/kit';
import {
  type CentralPackage,
  type MsProject,
  type PackagesProps,
  readCsproj,
  readPackagesProps,
} from '../../../../../libraries/library-dotnet/0.0.1/public';
import {
  type KnownVersion,
  type PackageBrief,
  type PackageDetails,
  type SearchFound,
  knownOf,
  newerThan,
} from '../../format/nuget';
import type { PropsBox } from '../../document';
import { kind as projectKind } from '../../../../code-dotnet-project/0.0.1/public';
import { briefOf, isUnanswered, offlineWhy, said } from '../live';
import { useEffect, useState } from 'preact/hooks';

/** The type the service of the tool is called by. */
export const TYPE = `adp/${kind.name}`;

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

/* the name under which this browser keeps how a person looks at a file's packages */
export const lookOf = (item: Item): string => `netpkgs:${item.id}`;

export interface Look {
  readonly list?: List;
  readonly scope?: string;
  readonly prerelease?: boolean;
  readonly below?: boolean;
  readonly byName?: boolean;
  readonly folded?: readonly Section[];
}

/* how much room the details have, as their sash was last dragged to in this browser, for every file of packages: how
   wide they are beside the list, and how high below it */
export const DETAILS_SIZE = 'netpkgs-details';

export interface DetailsSize {
  readonly wide?: number;
  readonly high?: number;
}

export const detailsSize = (host: ToolHost): DetailsSize =>
  (host.shell.looked(DETAILS_SIZE) as DetailsSize | undefined) ?? {};

export const NO_PROPS = readPackagesProps('<Project />');

export const same = (a: string, b: string): boolean => a.toLowerCase() === b.toLowerCase();

/* how long a person stops typing before their search is asked */
export const TYPED_MS = 300;

/* how often what nuget.org did not answer is asked again */
export const AGAIN_MS = 30_000;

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
export function updateOf(props: PackagesProps, one: CentralPackage, prerelease: boolean): string | undefined {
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

/* a search for packages: what it found, and asking for more of it or once more */
export interface Search {
  readonly found: SearchFound & { readonly of: string };
  readonly searching: boolean;
  readonly more: () => void;
  readonly again: () => void;
}

/* the packages a search finds, asked once a person stops typing; more adds the next ones */
export function useSearch(shown: NetPackagesShown, on: boolean, find: string, prerelease: boolean): Search {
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
