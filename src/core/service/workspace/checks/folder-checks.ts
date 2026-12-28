/* The checks of items that are folders (etalii.adp spec 124, contracts/folder-checks.md): what a tool finds wrong in the
   files of an item of its kind as a whole, as a compiler does (FolderChecks, src/core/platform/service/statement.ts).
   They run beside everything else, one at a time in a project: once the project was read, and again a moment after a
   file changed that a check listed or read, or tried to read. What a check found stands until the next one ends. */
import type { FolderChecks, FolderFinding } from '../../../platform/service/statement';

/* how long after the last change a check starts, so that several changes together are checked once */
export const SETTLE_MS = 150;
/* a check is given no more files than this, so that a folder somebody unpacked into an item holds up nothing */
export const MOST_FILES = 20_000;
/* where a package manager puts packages: read where a check asks, never listed */
export const PACKAGES = 'node_modules';
/* the files a package manager writes last in such a folder, by which an installation nobody here started is seen */
export const INSTALLED: ReadonlySet<string> = new Set([
  '.package-lock.json',
  '.modules.yaml',
  '.yarn-state.yml',
  '.yarn-integrity',
]);

/** How far the check of an item is, and what the last one that ended came to. */
export interface CheckState {
  readonly itemId: string;
  readonly state: 'off' | 'waiting' | 'checking' | 'checked' | 'failed';
  readonly errors: number;
  readonly warnings: number;
  /* the packages whose types were not found, and what checked it, as `TypeScript 6.0.3` */
  readonly missing: readonly string[];
  readonly by: string;
}
/** What a check found, by the path of its file from the project's root folder; empty for the item as a whole. */
export interface FolderFound extends Omit<FolderFinding, 'path'> {
  readonly itemId: string;
  readonly path: string;
}

/* what is kept of one item that is checked */
export interface Checked {
  readonly id: string;
  path: string;
  /* its tool, by its folder */
  readonly tool: string;
  checks: FolderChecks;
  settings: Readonly<Record<string, unknown>>;
  state: CheckState;
  found: readonly FolderFound[];
  /* the files it listed, those it read or tried to, and the folders that were left out as git ignores them, each from
     the project's root folder */
  listed: Set<string>;
  read: Set<string>;
  skipped: Set<string>;
  timer?: ReturnType<typeof setTimeout> | undefined;
  running?: AbortController | undefined;
}

export const within = (path: string, folder: string): boolean =>
  !folder || path === folder || path.startsWith(`${folder}/`);
export const joined = (folder: string, name: string): string => (folder ? `${folder}/${name}` : name);

/* a path from a folder, with .. where it leads up, as one from the project's root folder; undefined above that */
export function resolved(folder: string, path: string): string | undefined {
  const parts = folder ? folder.split('/') : [];
  for (const part of path.split('/')) {
    if (part === '..') {
      if (!parts.length) {
        return undefined;
      }
      parts.pop();
    } else if (part && part !== '.') {
      parts.push(part);
    }
  }
  return parts.join('/');
}

/* a path from the project's root folder as one from a folder */
export function relative(folder: string, path: string): string {
  const from = folder ? folder.split('/') : [];
  const to = path.split('/');
  let same = 0;
  while (same < from.length && from[same] === to[same]) {
    same++;
  }
  return [...from.slice(same).map(() => '..'), ...to.slice(same)].join('/');
}
