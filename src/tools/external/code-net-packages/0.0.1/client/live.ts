/* What a page has of nuget.org and of the last restore, kept while it is open and shared by every view: the versions of
   the packages (briefs), the details of the versions that were chosen, and what each project's restore brought along.
   It is asked of the tool's service, a handful of packages at a time so that the list fills while it is read, and never
   twice unless a person presses Refresh. A question that fails is said once in the Problems of the item
   (host.problems.failed). */
import type { Item, ToolHost } from '../../../../../core/client/common/tool/kit';
import type { PackageBrief, PackageDetails, PackagesFound, RestoredProject } from '../model/nuget';

/* how many packages one call asks */
const SOME = 16;

const briefs = new Map<string, PackageBrief>();
/* the packages nuget.org has not, as those of a feed of a company's own */
const unknown = new Set<string>();
const underWay = new Set<string>();
/* those whose question failed, which are not asked again until Refresh */
const failed = new Set<string>();
const details = new Map<string, PackageDetails | 'asked' | 'none'>();
const restored = new Map<string, readonly RestoredProject[]>();
let offline: string | undefined;

const told = new Set<() => void>();
const tell = (): void => {
  for (const one of told) {
    one();
  }
};
/** Calls back whenever something was learnt; answers how to stop. */
export function watchLookups(changed: () => void): () => void {
  told.add(changed);
  return () => void told.delete(changed);
}

const keyOf = (id: string): string => id.toLowerCase();
const saidOf = (error: unknown): string => (error instanceof Error ? error.message : String(error));

/** What is known of a package; nothing until it was looked up, or where nuget.org has it not. */
export const briefOf = (id: string): PackageBrief | undefined => briefs.get(keyOf(id));
/** Whether nuget.org has no package of an id. */
export const isUnknown = (id: string): boolean => unknown.has(keyOf(id));
/** Why nothing can be looked up here, where it cannot. */
export const offlineWhy = (): string | undefined => offline;
/** Whether packages are being looked up. */
export const isLooking = (): boolean => underWay.size > 0;

/** Looks up the packages that were not yet; every one of them again where fresh. */
export async function lookUp(host: ToolHost, item: Item, ids: readonly string[], fresh = false): Promise<void> {
  const asked = [...new Map(ids.map(id => [keyOf(id), id])).values()].filter(id => {
    const key = keyOf(id);
    return !underWay.has(key) && (fresh || !(briefs.has(key) || unknown.has(key) || failed.has(key)));
  });
  if (!asked.length || (offline !== undefined && !fresh)) {
    return;
  }
  asked.forEach(id => underWay.add(keyOf(id)));
  let refused: string | undefined;
  tell();
  for (let at = 0; at < asked.length; at += SOME) {
    const some = asked.slice(at, at + SOME);
    try {
      /* what failed once is not asked again for the rest: one refusal says it */
      if (refused === undefined) {
        const found = await host.service.call<PackagesFound>(item, 'packages', { ids: some, fresh });
        offline = found.offline;
        found.packages.forEach(one => briefs.set(keyOf(one.id), one));
        found.unknown.forEach(id => unknown.add(keyOf(id)));
      }
      some.forEach(id => (refused === undefined ? failed.delete(keyOf(id)) : failed.add(keyOf(id))));
    } catch (error) {
      refused = saidOf(error);
      some.forEach(id => failed.add(keyOf(id)));
    }
    some.forEach(id => underWay.delete(keyOf(id)));
    tell();
  }
  if (refused !== undefined) {
    host.problems.failed(item, refused);
  }
}

/** The details of a version of a package, asked for the first time they are wanted; nothing while they are on their way
    or where there are none. */
export function detailsOf(id: string, version: string): PackageDetails | undefined {
  const known = details.get(`${keyOf(id)}@${version}`);
  return typeof known === 'object' ? known : undefined;
}
/* Looks up the details of a version of a package, once, unless the page is offline. */
export async function lookIn(host: ToolHost, item: Item, id: string, version: string): Promise<void> {
  const key = `${keyOf(id)}@${version}`;
  if (details.has(key) || offline !== undefined) {
    return;
  }
  details.set(key, 'asked');
  try {
    details.set(key, (await host.service.call<PackageDetails | null>(item, 'details', { id, version })) ?? 'none');
  } catch (error) {
    details.set(key, 'none');
    host.problems.failed(item, saidOf(error));
  }
  tell();
}

/** What the last restore of the item's projects brought along; nothing until it was read. */
export const restoredOf = (item: Item): readonly RestoredProject[] => restored.get(item.id) ?? [];
/* Reads what the projects restored of their packages, where the page has a service to ask. */
export async function readRestored(host: ToolHost, item: Item, projects: readonly string[]): Promise<void> {
  try {
    restored.set(item.id, await host.service.call<readonly RestoredProject[]>(item, 'brought', { projects }));
  } catch {
    /* a page without a service of its own, as a guest of a collaboration, shows none */
    restored.set(item.id, []);
  }
  tell();
}
/** Forgets the details that were read, so that Refresh reads them again. */
export function forgetDetails(): void {
  details.clear();
}
