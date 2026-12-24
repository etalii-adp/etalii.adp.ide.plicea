/* What the service asks the compiler beside it, and what that answers (worker/worker.ts). The compiler reaches no file:
   it is handed what it asks for, by paths from the folder that is checked, and asks until it lacks nothing. What it was
   handed it keeps for the next check of the same folder. */

/** What a path holds: a file's text, with where it really is where a link in the file system leads elsewhere; that it is
    a folder; or nothing. */
export type Held = { readonly text: string; readonly real?: string } | 'folder' | null;

/** What is asked of the compiler. */
export interface CheckAsked {
  /** the folder that is checked, by the id of its item */
  readonly item: string;
  /** what the compiler answers by, once it took this; and what it took last of the folder, where it was handed anything:
      where it is not that, as a worker that was started anew, it answers `lost` and is handed all of it again */
  readonly token: string;
  readonly since?: string;
  /** every file under the folder */
  readonly files: readonly string[];
  /** what the paths hold that are other than they were, or that it asked for */
  readonly held: Readonly<Record<string, Held>>;
}

/** One thing the compiler found, in a file by its path from the folder, or of the folder where that is empty. */
export interface CheckFound {
  readonly path: string;
  readonly line?: number;
  readonly column?: number;
  readonly severity: 'error' | 'warning';
  readonly code: string;
  readonly message: string;
}
export type CheckAnswer =
  | { readonly lost: true }
  | { readonly lacks: readonly string[] }
  | {
      readonly found: readonly CheckFound[];
      /** the packages whose types were not found */
      readonly missing: readonly string[];
      readonly version: string;
    };
