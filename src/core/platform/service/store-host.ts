/* What the program hands a tool that answers a storage service (etalii.adp spec 113, FR-011,
   contracts/store-host.md): who calls, the projects that are open, recording a change in a project's history, and the
   program's own folder. A store tool imports nothing of the program's service; the program's workspace is a StoreHost
   with the few functions it adds (src/core/service/workspace/store-host.ts). Each member is what the store tools use,
   and no more. */
import type { DescMessage, DescMethodUnary, MessageInitShape, MessageShape } from '@bufbuild/protobuf';
import type { GitRoot } from '../git-state';
import type { ItemsForm } from './items';

/* one change to a project's files, as a command carries them out (the program's write.ts has the same) */
export type StoreStep =
  | { do: 'folder'; path: string }
  | { do: 'rename'; from: string; to: string }
  | { do: 'write'; path: string; bytes: Uint8Array; base: string | null }
  | { do: 'remove'; path: string };
/* one call: its id, and the user it is made for */
export interface StoreCall {
  id: string;
  user: string;
}
/* who calls, as an account of the program */
export interface StoreAccount {
  id: string;
  name: string;
  email: string;
}
/* an element of a project, as its folders were read */
export interface StoreNode {
  id: string;
  /* where it is, from the project's root folder; empty for the root */
  path: string;
  found: { name: string; folder: boolean };
  /* of a link: where it leads, once it was followed */
  linked?: { followed?: { editable: boolean } } | undefined;
  /* the link an element is read through, for one that is in a linked project */
  via?: StoreNode | undefined;
}
/* where a link of a project leads: the repository, the commit and the folder in it that are read, the work tree they
   are in, and the branch or tag it follows */
export interface StoreFollowed {
  repository: string;
  commit: string;
  root: string;
  tree: string;
  ref: string;
  tag: boolean;
  /* true where the folder is read as it is checked out, and is changed under the link */
  editable: boolean;
  heads: Array<{ name: string; tag: boolean; hash: string }>;
}
/* a project's folders on disk, as the program reads them */
export interface StoreDisk {
  readonly id: string;
  root: StoreNode;
  absolute: (path: string) => Promise<string>;
  /* the links that are read from a clone the program keeps, and those that are read as they are checked out, whose
     files are changed here */
  linkedRoots: () => Array<{ link: StoreNode; followed: StoreFollowed }>;
  ownRoots: () => Array<{ link: StoreNode; followed: StoreFollowed }>;
  updating: <T>(run: () => Promise<T>) => Promise<T>;
  update: (node: StoreNode) => Promise<{ before: string; after: string; ref: string; paths: string[] }>;
  levelsRead: () => Promise<void>;
  node: (id: string) => StoreNode | undefined;
  at: (path: string) => StoreNode | undefined;
}
/* a project that is open */
export interface OpenedProject {
  disk: StoreDisk;
  revisions: { status: number; git: number };
  /* what git says of the repository its root folder is in */
  git: GitRoot;
  /* what git says of the folders its links read as they are checked out, by the id of the link */
  roots: ReadonlyMap<string, GitRoot>;
  /* done when the command that is being carried out is: the next one is worked out from the files as it left them */
  turn: Promise<unknown>;
  conflicted: string[];
  asked: Set<string>;
  knowing: Promise<void>;
}
/* a window's connection, as the server is told who holds what open */
export interface StoreConnection {
  /* the id of the account signed in over it; empty before a sign-in */
  account: string;
  holds: (projectId: string, itemId: string) => boolean;
}
/* the server the program answers calls with, and tells the windows with */
export interface StoreServer {
  on: <I extends DescMessage, O extends DescMessage>(
    method: DescMethodUnary<I, O>,
    run: (request: MessageShape<I>, call: StoreCall) => MessageInitShape<O> | Promise<MessageInitShape<O>>,
    afresh?: boolean,
  ) => void;
  emit: <D extends DescMessage>(
    store: string,
    projectId: string,
    revision: number,
    call: StoreCall,
    schema: D,
    changes: MessageInitShape<D> | MessageShape<D> | ((connection: StoreConnection) => MessageInitShape<D> | null),
  ) => void;
  connections: (each: (connection: StoreConnection) => void) => void;
}
/* a document's text as it is to be written: its path, the version it was read as, and its text afterwards */
export interface StoreDocumentChange {
  readonly path: string;
  readonly version: string;
  readonly text: string;
}
/** An element that takes another name, as a document that is linked with an item takes the item's name. */
export interface StoreRename {
  readonly rename: string;
  readonly name: string;
}
/** What linking changes: the text of a document, or the name of an element. */
export type StoreLinkChange = StoreDocumentChange | StoreRename;
/* what the program hands the tool that links items of documents (ide-links): the documents whose tools list items
   (src/core/platform/service/items.ts), their files as they are now, a file of its own in the program's data folder, and the
   writes of documents, before each of which it is asked what other documents become with it */
export interface StoreLinks {
  /* the elements of a project whose tool lists items, and the form of the tool of one; none for a folder, a link or
     what is read through one */
  holders: (opened: OpenedProject) => StoreNode[];
  /* every element of a project that can itself be linked with items: its own, not the root, not one of a link */
  elements: (opened: OpenedProject) => StoreNode[];
  formOf: (opened: OpenedProject, node: StoreNode) => ItemsForm<unknown> | undefined;
  /* the path of the file of an element's document: its own file, or the first of the files its kind is kept as */
  documentOf: (opened: OpenedProject, node: StoreNode) => string | undefined;
  /* the name of an element's kind, and the names of the levels above it, from the project down */
  kindOf: (opened: OpenedProject, node: StoreNode) => string;
  above: (opened: OpenedProject, node: StoreNode) => string[];
  /* the size and moment of the file of an element's document, as one mark that changes when the file does; none where it is gone */
  seen: (opened: OpenedProject, node: StoreNode) => Promise<string | undefined>;
  /* the text of the file of an element's document and its version, or why it is no text */
  read: (opened: OpenedProject, node: StoreNode) => Promise<{ text: string; version: string } | { notText: string }>;
  /* a file of the program's data folder, outside every project, by its path there */
  kept: (name: string) => Promise<string | null>;
  keep: (name: string, text: string) => Promise<void>;
  /* runs after the command that is being carried out on a project, as the next one */
  inTurn: <T>(opened: OpenedProject, run: () => Promise<T>) => Promise<T>;
  /* writes documents over the versions they were read as, as one command */
  write: (opened: OpenedProject, call: StoreCall, label: string, changes: readonly StoreLinkChange[]) => Promise<void>;
  /* asked before a document's text is written: what other documents become with it, as part of the same command */
  follow: (opened: OpenedProject, path: string, text: string) => Promise<readonly StoreLinkChange[]>;
  /* asked before an element takes another name: what the documents that hold an item linked with it become */
  named: (opened: OpenedProject, nodeId: string, name: string) => Promise<readonly StoreLinkChange[]>;
}
export interface StoreHost {
  server: StoreServer;
  /* for the tool that links items of documents (ide-links) */
  links: StoreLinks;
  /* the projects that are open */
  opened: {
    of: (call: StoreCall, projectId: string) => Promise<OpenedProject>;
    changed: (projectId: string, paths: Iterable<string>, call?: StoreCall, forGit?: boolean) => Promise<void>;
    tellStatus: (opened: OpenedProject, call?: StoreCall) => Promise<void>;
    /* told when git's state of a project changed: a store tool sets it */
    gitChanged: (opened: OpenedProject) => void;
  };
  accounts: { byId: (id: string) => StoreAccount | undefined };
  /* who a commit of an account is by, where the program says so and not git */
  commitsAs?: (
    account: StoreAccount,
  ) => { name: string; email: string } | undefined | Promise<{ name: string; email: string } | undefined>;
  /* the program's own folders: an account's changelists and shelf are kept in its data folder */
  folders: { data: string };
  clock: { now: () => number };
  /* the account a call is made for */
  accountOf: (call: StoreCall) => StoreAccount;
  /* carries out a command on a project's files, kept to be taken back and told to every window */
  carryOut: (
    opened: OpenedProject,
    call: StoreCall,
    label: string,
    steps: readonly StoreStep[],
    typed?: boolean,
    kept?: boolean,
  ) => Promise<unknown>;
  /* the refusal of a change to what is read through a link */
  readOnly: (link: StoreNode) => Error;
  /* where a repository a link names is on this computer, if it is */
  localPathOf: (address: string, base: string) => Promise<string | null>;
  /* the version of a file's bytes, as a window is told it */
  versionOf: (bytes: Uint8Array) => string;
}
