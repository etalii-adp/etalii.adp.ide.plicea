/* What the checks of the host's project found in the documents a collaboration shares (etalii.adp spec 124, FR-021):
   what is wrong with each, and how far the check of each is that is checked as a whole. A guest's page shows them as
   the host's does. Of the host's computer nothing else is told: no finding of an item that is not shared, and no path
   but that of a file in the shared item itself, from its own folder. */
import type { Item, ItemChecked, Problem } from '../views';

/* the most findings a message holds, and the longest text of one, in characters: more are counted, and not told */
export const MOST_FINDINGS = 500;
export const LONGEST_FINDING = 1_000;
/* the longest name of who found one */
export const LONGEST_BY = 64;

export const FINDING_SEVERITIES = ['error', 'warning', 'info'] as const;
export const CHECK_STATES = ['off', 'waiting', 'checking', 'checked', 'failed'] as const;

/** One thing a check of the host found in a shared item. */
export interface SharedFinding {
  item: string;
  severity: (typeof FINDING_SEVERITIES)[number];
  message: string;
  /* the file of the item's own folder it is in, from that folder, and the place in it */
  file?: string;
  line?: number;
  column?: number;
  /* what the program that found it calls it, as TS2322 */
  code?: string;
  /* who found it, as the name of a language service (etalii.adp spec 126, FR-044) */
  by?: string;
}
/** How far the check of a shared item is. */
export interface SharedCheck {
  item: string;
  state: (typeof CHECK_STATES)[number];
  errors: number;
  warnings: number;
  missing: string[];
  by: string;
}
/** What the host tells its guests of the checks. */
export interface SharedFindings {
  findings: SharedFinding[];
  checks: SharedCheck[];
}

/* a path of the project as a guest is told it in a message: the name of the file alone */
const nameOf = (path: string): string => path.slice(path.lastIndexOf('/') + 1);

function findingOf(
  { severity, message, paths, line, column, toolCode, foundBy }: Problem,
  item: Item,
  folders: readonly string[],
): SharedFinding {
  const [file] = folders
    .filter(folder => !!folder)
    .flatMap(folder => paths.filter(path => path.startsWith(`${folder}/`)).map(path => path.slice(folder.length + 1)));
  /* the longest first, so that a path that begins another is not cut out of it */
  const words = [...paths]
    .sort((one, other) => other.length - one.length)
    .reduce((text, path) => text.replaceAll(path, nameOf(path)), message);
  return {
    item: item.id,
    severity,
    message: words.slice(0, LONGEST_FINDING),
    ...(file ? { file } : {}),
    ...(line ? { line, column: column ?? 1 } : {}),
    ...(toolCode ? { code: toolCode } : {}),
    ...(foundBy ? { by: foundBy.slice(0, LONGEST_BY) } : {}),
  };
}

/** What was found in the items that are shared, of everything that was found in the project: `folderOf` is where an
    item is from the project's root folder. */
export function findingsOf(
  items: readonly Item[],
  status: { readonly problems: readonly Problem[]; readonly checked: (item: Item) => ItemChecked | undefined },
  folderOf: (item: Item) => string,
): SharedFindings {
  const shared = new Set(items.map(item => item.id));
  /* The shared item a problem is told of: its own, or the one above it whose check found it, as a component whose
     files a guest does not open. What is wrong with any other item under a shared one is not told. */
  const toldOf = ({ item }: Problem): Item | undefined => {
    if (shared.has(item.id)) {
      return item;
    }
    for (let at = item.parent; at; at = at.parent) {
      if (status.checked(at)) {
        return shared.has(at.id) ? at : undefined;
      }
    }
    return undefined;
  };
  /* the folders the file of a problem is named from: that of the item it is told of, or, where that item is the file
     itself, that of the shared item above it whose check found it */
  const foldersOf = (item: Item): string[] => {
    const folders = [folderOf(item)];
    for (let at = item.parent; at; at = at.parent) {
      if (shared.has(at.id) && status.checked(at)) {
        folders.push(folderOf(at));
      }
    }
    return folders;
  };
  return {
    findings: status.problems
      .flatMap(problem => {
        const item = toldOf(problem);
        return item ? [findingOf(problem, item, foldersOf(item))] : [];
      })
      .slice(0, MOST_FINDINGS),
    checks: items.flatMap(item => {
      const checked = status.checked(item);
      return checked ? [{ item: item.id, ...checked, missing: [...checked.missing] }] : [];
    }),
  };
}
