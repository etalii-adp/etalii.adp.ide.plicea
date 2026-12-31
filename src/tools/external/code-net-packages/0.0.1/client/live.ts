/* What a page has of nuget.org and of the last restore, kept while it is open and shared by every view: the versions of
   the packages (briefs), the details of the versions that were chosen, and what each project's restore brought along.
   It is asked of the tool's service, a handful of packages at a time so that the list fills while it is read, and never
   twice unless a person presses Refresh. A question that fails is a problem of the item for as long as it is unanswered
   (host.problems.report): it is asked again now and then while the page is open, and when it is opened again, and the
   problem goes once nuget.org answers it. */
import type { Item, ToolHost, ToolProblem } from '../../../../../core/client/portal/tool/kit';
import type { PackageBrief, PackageDetails, PackagesFound, RestoredProject } from '../format/nuget';

/* how many packages one call asks */
const SOME = 16;

const briefs = new Map<string, PackageBrief>();
/* the packages nuget.org has not, as those of a feed of a company's own */
const unknown = new Set<string>();
const underWay = new Set<string>();
/* those whose question failed, which are not asked again while the problem that says so stands, but by askAgain and
   Refresh */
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
/** Calls back whenever something was learned; answers how to stop. */
export function watchLookups(changed: () => void): () => void {
  told.add(changed);
  return () => void told.delete(changed);
}

/** What is asked of nuget.org, each with a problem of its own while it is unanswered. */
export type Asking = 'packages' | 'details' | 'search';
/* why each question of an item is unanswered, by the id of the item */
const unanswered = new Map<string, Map<Asking, string>>();
/* how many views show each item, by its id: an answer that comes once the last is closed says nothing any more */
const views = new Map<string, number>();
/** Says in the Problems of the item why a question is unanswered, or takes that away once it is answered. */
export function said(host: ToolHost, item: Item, asking: Asking, why?: string): void {
  if (!views.has(item.id)) {
    return;
  }
  const whys = unanswered.get(item.id) ?? new Map<Asking, string>();
  if (why === undefined) {
    whys.delete(asking);
  } else {
    whys.set(asking, why);
  }
  unanswered.set(item.id, whys);
  /* the same reason of two questions is one problem */
  const found = [...new Set(whys.values())].map((message): ToolProblem => ({ severity: 'error', message }));
  host.problems.report(item, found, 'nuget.org');
}
/** Whether a question of the item is unanswered. */
export const isUnanswered = (item: Item, asking: Asking): boolean => !!unanswered.get(item.id)?.has(asking);
/** Counts a view of the item that opens. */
export function enter(item: Item): void {
  views.set(item.id, (views.get(item.id) ?? 0) + 1);
}
/** Takes the item's unanswered questions out of the Problems when its last view closes; they are asked again when one
    opens. */
export function leave(host: ToolHost, item: Item): void {
  const others = (views.get(item.id) ?? 1) - 1;
  if (others > 0) {
    views.set(item.id, others);
    return;
  }
  views.delete(item.id);
  unanswered.delete(item.id);
  host.problems.report(item, [], 'nuget.org');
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

/** Asks again for the packages whose question failed. */
export async function askAgain(host: ToolHost, item: Item): Promise<void> {
  if (isUnanswered(item, 'packages')) {
    await lookUp(host, item, [...failed], true);
  }
}
/** Looks up the packages that were not yet; every one of them again where fresh. */
export async function lookUp(host: ToolHost, item: Item, ids: readonly string[], fresh = false): Promise<void> {
  if (fresh) {
    /* one that is wanted no longer is no problem either */
    failed.clear();
  }
  const isSaid = isUnanswered(item, 'packages');
  const asked = [...new Map(ids.map(id => [keyOf(id), id])).values()].filter(id => {
    const key = keyOf(id);
    return !underWay.has(key) && (fresh || !(briefs.has(key) || unknown.has(key) || (isSaid && failed.has(key))));
  });
  if (!asked.length && !failed.size) {
    said(host, item, 'packages');
  }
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
  /* an answer about some packages does not answer for those that failed before */
  if (refused !== undefined || !failed.size) {
    said(host, item, 'packages', refused);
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
  const known = details.get(key);
  if (known !== undefined || offline !== undefined) {
    if (known !== 'asked') {
      said(host, item, 'details');
    }
    return;
  }
  details.set(key, 'asked');
  try {
    details.set(key, (await host.service.call<PackageDetails | null>(item, 'details', { id, version })) ?? 'none');
    said(host, item, 'details');
  } catch (error) {
    /* it is asked again the next time it is wanted */
    details.delete(key);
    said(host, item, 'details', saidOf(error));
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
