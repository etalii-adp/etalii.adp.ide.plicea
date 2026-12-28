/* What the check of a tool finds, in a document or in the files of an item that is a folder: the shapes the statement of
   a tool's service (statement.ts) and the host its calls get (tool-service.ts) share. */
import type { ToolWorkers } from './tool-work';

/* What a check found, where a sentence alone says too little (etalii.adp spec 117, FR-011): how bad it is, an error
   where the file breaks its format and a warning otherwise, and where in the file it is, by its line and column from
   1, which Problems open the file as text at. A sentence alone is a warning of no place. */
export interface Finding {
  readonly message: string;
  readonly severity?: 'error' | 'warning';
  readonly line?: number;
  readonly column?: number;
}

/** What is wrong in the files of an item that is kept as a folder, taken together, as a compiler finds it (etalii.adp spec
    124, contracts/folder-checks.md). The service runs it beside everything else once the project was read, and again a
    moment after a file changed that it listed or read, or tried to read, or a setting of its tool. What it finds
    replaces all it found before; what it throws is a warning of the item (src/core/service/workspace/checks/folder-checks.ts). */
export type FolderChecks = (folder: {
  /** the item, by its id */
  readonly item: string;
  /** every file under the item, by its path from its folder; what git ignores and node_modules are left out */
  readonly files: () => Promise<readonly string[]>;
  /** a file as text by its path from the item's folder, with .. where it is above it, or that a folder is there;
      undefined where nothing is, or what is no text, too large or outside the project's folders */
  readonly read: (path: string) => Promise<string | 'folder' | undefined>;
  /** where a path really is, by its path from the item's folder too, where a link in the file system leads there, as a
      package manager makes them; undefined where that is outside the project's folders */
  readonly real: (path: string) => Promise<string | undefined>;
  /** the tool's own settings as the project's levels say them, as DocumentChecks are given them */
  readonly settings: Readonly<Record<string, unknown>>;
  readonly worker: ToolWorkers;
  /** a newer check replaces this one, or the project closed */
  readonly signal: AbortSignal;
}) => Promise<FolderChecked>;
/** What such a check came to: `off` where a setting says that nothing is checked. */
export interface FolderChecked {
  readonly findings: readonly FolderFinding[];
  readonly state:
    | {
        readonly errors: number;
        readonly warnings: number;
        /* the packages it did not find, and what checked it, as `TypeScript 6.0.3` */
        readonly missing?: readonly string[];
        readonly by?: string;
      }
    | 'off';
}
/** One thing it found: in a file by its path from the item's folder, or of the item as a whole where that is empty. */
export interface FolderFinding extends Finding {
  readonly path: string;
  /* what the program that found it calls it, as TS2322 */
  readonly code?: string;
}
