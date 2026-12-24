/* What a tool's folder declares of itself to the service, in its service/service.ts (etalii.adp spec 110, FR-022): how a
   collaboration shares its document, and how its document holds items of its own. Typed, so that a mistake in its
   shape is a type error, and gathered by tools.mjs from the file alone. The reader of its folder that reads with a
   parser for Node is its disk/html.ts, gathered by its being there, so that what a collaboration takes in holds
   no parser for Node. */
import type { Sharing } from '../../storage/collaborate/forms';
import type { InsideForm } from './inside';
import type { AgentForm } from './agent';
import type { ItemsForm } from './items';
import type { ToolCalls, ToolFound } from './tool-service';
import type { ToolFunction } from './functions';
import type { ToolWorkers } from './tool-work';

/* What is wrong in the file of a document of a tool beside what keeps its tool from reading it (its client/reads.ts):
   each a sentence for the person who keeps the file, by where in it, which the Problems list as warnings of the
   item, with Open as Text. The service runs it each time the file is another (src/core/service/workspace/project.ts),
   whoever changed it: the IDE, an agent, git or an editor outside Plicea. It is given the file's text (empty for a
   document that is an .adp of its own, which the service reads itself), and the document where the service read one
   of it, as JSON or by the tool's form on disk. A document a check finds fault with is still opened, and nothing is
   refused for what it finds. Where its entry in the .adp of its level carries keys its kind names (entry-keys.ts), as
   the version of NVG a NATO Vector Graphics file is read as, it is given them too, and checked again when they change.
   So are the tool's own settings (its settings panel, toolSettings.<kind>.<key>) as the project's levels say them, the
   project's, the workspace's and the host instance's, never a person's own, so that everyone in a project sees the
   same Problems: a key no level sets is not given, and the files of the kind are checked again when one changes. */
export type DocumentChecks = (file: {
  readonly text: string;
  /* of a kind whose file is no text (ToolKind.binary), the start of the file, 1 MB at most, and no text */
  readonly start?: Uint8Array;
  /* the name of the file, as score.ly, where the service checks one */
  readonly name?: string;
  readonly document?: unknown;
  readonly keys?: Readonly<Record<string, string>>;
  readonly settings?: Readonly<Record<string, unknown>>;
  /* a file beside the document by its path from the folder its file is in, as text, or undefined where it is not
     there or is no text; the document is checked again when a file it read changes (etalii.adp spec 120) */
  readonly beside?: (path: string) => Promise<string | undefined>;
  /* the same file as its bytes, for one that is no text, as a PDF file */
  readonly besideBytes?: (path: string) => Promise<Uint8Array | undefined>;
}) => readonly string[] | Promise<readonly string[]>;
/* The checks of a tool whose findings say how bad each is and where it is (Finding), as those of a file format with a
   schema of its own: the same as DocumentChecks otherwise. */
export type FindingChecks = (file: {
  readonly text: string;
  /* of a kind whose file is no text (ToolKind.binary), the start of the file, 1 MB at most, and no text */
  readonly start?: Uint8Array;
  /* the name of the file, as score.ly, where the service checks one */
  readonly name?: string;
  readonly document?: unknown;
  readonly keys?: Readonly<Record<string, string>>;
  readonly settings?: Readonly<Record<string, unknown>>;
  /* a file beside the document by its path from the folder its file is in, as text, or undefined where it is not
     there or is no text; the document is checked again when a file it read changes (etalii.adp spec 120) */
  readonly beside?: (path: string) => Promise<string | undefined>;
  /* the same file as its bytes, for one that is no text, as a PDF file */
  readonly besideBytes?: (path: string) => Promise<Uint8Array | undefined>;
}) => ReadonlyArray<string | Finding> | Promise<ReadonlyArray<string | Finding>>;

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
    replaces all it found before; what it throws is a warning of the item (src/core/service/workspace/folder-checks.ts). */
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

export interface ToolService {
  /* what is wrong in the file of one of its documents (DocumentChecks); a tool with a file format of its own has one */
  readonly checks?: DocumentChecks | FindingChecks;
  /* what is wrong in the files of one of its items that is a folder, taken together (FolderChecks) */
  readonly folderChecks?: FolderChecks;
  readonly collaborate?: Sharing | readonly Sharing[];
  // oxlint-disable-next-line typescript/no-explicit-any -- one slot holds the form of every tool's own document type, read and written both ways, so no one type fits
  readonly inside?: InsideForm<any>;
  /* what the agent a person set may read and do with its documents (src/core/platform/service/agent.ts) */
  // oxlint-disable-next-line typescript/no-explicit-any -- one slot holds the form of every tool's own document type, read and written both ways, so no one type fits
  readonly agent?: AgentForm<any>;
  /* the items of its documents that can be linked with items of other documents, and how it follows an update of one
     (src/core/platform/service/items.ts); every diagram has it */
  // oxlint-disable-next-line typescript/no-explicit-any -- one slot holds the form of every tool's own document type, read and written both ways, so no one type fits
  readonly items?: ItemsForm<any>;
  /* what its pages ask its service (src/core/platform/service/tool-service.ts), by the names of the calls; those of a
     tool without a kind (named) are answered for the items it was added to */
  readonly calls?: ToolCalls;
  /* what its settings come to on the computer the program runs on, by their keys, as the program a path leads to and its
     version, which the Settings dialog shows under each (ToolSetting.found) */
  readonly found?: Readonly<Record<string, ToolFound>>;
  /* what a tool without a kind offers the agent on no document (src/core/platform/service/functions.ts); its tool.ts
     names it (named) */
  readonly functions?: readonly ToolFunction[];
  /* what it does when this version of it is unloaded while the program runs, as when a project runs another version or
     the tool is taken away (src/core/loader/registry.ts): it lets go of what it holds open, as timers, watches and
     connections. A tool that holds nothing says nothing. */
  readonly dispose?: () => void | Promise<void>;
}
