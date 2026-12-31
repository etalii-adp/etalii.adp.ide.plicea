/* What a tool says to the page: its problems, its Git, its language help, its views and settings. */
import type { KindName } from '../../platform/shapes';
import type {
  DocMode,
  FailedStep,
  Item,
  ItemChecked,
  KindInfo,
  PropGroup,
  ShownProblem,
  ToolProblem,
  ToolSetting,
} from './types';
import type { MenuEntry, MenuItem } from './popups';
import type { FileNamed, FileOf } from '../../storage';
import type { Collaborator, HostCollaborate, KeptView } from './contract';
import type { Doing as Reported, Participant } from '../../storage/collaborate/protocol';
import type { PageReach, PageToolbox, PartWindow, ServingTool } from './page-reach';
import type { HostDebug, PageDebug, PageLinks, Tool, ToolHost } from './host-shell';
import type { GuestCollaboration } from '../../storage/collaborate/guest/guest-collaboration';
import type { FormOf } from '../../platform/service/sharing';
import type { VNode } from 'preact';
import type { ToolLook } from '../../platform/client/language';

/* What the page asks of the part that holds the Problems (ide-problems): what the tools report they found wrong with the
   documents they show, and every problem there is now, which the Problems, the status bar, the Explorer and the
   Properties list alike */
export interface PageProblems {
  report: (item: Item, found: readonly ToolProblem[], from?: string) => void;
  now: () => readonly ShownProblem[];
  /* how far the service's check of an item's files is, where its tool checks them as a whole */
  checked: (item: Item) => ItemChecked | undefined;
  /* shows the window of the Problems; false where the page offers none */
  show: () => boolean;
  /* lists a failure of something that was done as an error of an item (the root where it is of no item), with a step
     that takes it again where there is one, and shows the Problems; false where this page shows no Problems, which
     says it in a notice then */
  failed: (message: string, item?: Item, step?: FailedStep) => boolean;
}
/* What the page asks of the part that holds git's window (ide-git): the commands of the title bar, its keys and the
   Explorer. */
export interface PageGit {
  update: () => void;
  askUpdate: () => void;
  push: () => void;
  manageRemotes: (root?: string) => void;
  noRemote: () => string;
  newBranch: () => void;
  branches: (button: HTMLElement, commands: readonly MenuItem[]) => void;
  history: (file: FileNamed, name: string) => void;
  commitShown: (hash: string) => void;
}
/* What the page asks of the part that holds the Commit tool window (ide-commit): committing and rolling back. */
export interface PageCommit {
  commit: (files?: readonly FileOf[]) => void;
  rollback: (files: readonly FileOf[]) => void;
  rollbackSelected: () => void;
}
/* What the page asks of a collaboration where several documents are shared together, as an area with what is under
   it: who looks where, which the Explorer shows, and where a page that follows another is led */
export interface PageFollowing {
  /* the others by the id of the document each looks at now, which the Explorer shows beside its item; the same map
     while nobody moved to another */
  places: () => ReadonlyMap<string, readonly Collaborator[]>;
  /* where this page, showing an item, follows another who looks at another of the documents now: the id of that
     document, which the page opens; undefined otherwise */
  leads: (item: Item) => string | undefined;
  /* calls back whenever anything of any collaboration of the page changed, as another moving to another document;
     answers how to stop */
  watchAll: (changed: () => void) => () => void;
}
/* What the page asks of the part that shares documents (etalii.adp spec 113, PageSharing): whether and with how many an
   item is shared, Undo in a shared document, a change the host made, and the end of every sharing. A page whose tools
   share nothing asks an empty one. */
export interface PageSharing {
  /* the capability a tool asks for to offer Collaborate and to draw the others' presence */
  readonly collaborate: HostCollaborate;
  /* who looks where, and where a page that follows another is led */
  readonly whereabouts?: PageFollowing;
  /* how many take part in an item that is shared, and 0 for one that is not */
  sharedBy: (item: Item) => number;
  /* whether an item is shared */
  shares: (item: Item) => boolean;
  /* a tab of a document was closed: a document shared on its own is shared no longer; a hierarchy stays shared */
  closed: (item: Item) => void;
  /* ends every sharing, as the page is left or signed out of */
  stopAll: () => void;
  /* calls back whenever a sharing starts, stops, or someone joins or leaves one */
  watch: (changed: () => void) => void;
  /* what is shared, in one text that changes when it does */
  summary: () => string;
  /* takes the host's last step in a shared document back, or does it again: why not, where it could not; undefined
     where the document is not shared on its own */
  undo: (item: Item, again: boolean) => Promise<string | undefined> | undefined;
  /* what Undo and Redo take back and make again there; undefined where the document is not shared on its own */
  labels: (item: Item) => { undo: string; redo: string } | undefined;
  /* the host changed a shared document: false where it is not shared, and it is written as any other */
  changed: (item: Item, doc: unknown, label: string, from?: unknown) => Promise<boolean>;
}
/* What the shared view of a guest asks of the part that shares documents: the presence it draws of the others */
export interface GuestPresenceOf {
  roster: (participants: readonly Participant[]) => void;
  presence: (by: string, doing: Reported) => void;
  changed: () => void;
  readonly collaborate: HostCollaborate;
  readonly whereabouts?: PageFollowing;
}
/* a tool window a part draws, with the stores of the page it reads: it is drawn again when they change */
export interface PartDrawn {
  readonly window: PartWindow;
  readonly stores: readonly string[];
  draw: () => void;
  /* Where a tool window can show as a document of the document area as well (the "Document Panel" of the menu of its
     button and its header): what it has there. What they read is read where the document area is drawn, so it is drawn
     again when that changed. */
  document?: () => WindowDocument;
}
/* What a tool window that shows as a document has: the buttons that stand where a document has the ways it shows, in
   their order, and the buttons it has beside the breadcrumbs, at their right, each as its icon */
export interface WindowDocument {
  readonly ways: readonly WindowButton[];
  readonly side?: readonly WindowButton[];
}
/* a button of a tool window that shows as a document, where a document has the ways it shows: what it says, its icon,
   whether it is on, and what it does */
export interface WindowButton {
  readonly label: string;
  readonly icon: string;
  readonly on?: boolean;
  run: () => void;
}
/* What the page asks of the part for languages (ide-language, etalii.adp spec 126, contracts/page-language.md): the
   code editor tells it the text of a file as it shows, and the status bar says how the language of the shown file is.
   Files are named by their address from the project's root. A page given none shows the editor as before. */
export interface PageLanguage {
  /* the language a file is of, where a tool serves its ending, and how its language service is, as far as is known */
  serves: (
    address: string,
  ) => { readonly name: string; readonly state: string; readonly offers: readonly string[] } | undefined;
  /* the text of a file as it shows, at each change of it; it is told on a little later, and not on the key's own turn */
  shown: (item: Item, address: string, text: string) => void;
  /* what the language service found in a file, with where each finding ends: what the editor underlines */
  marks: (address: string) => ReadonlyArray<{
    readonly line: number;
    readonly column: number;
    readonly endLine: number;
    readonly endColumn: number;
    readonly severity: 'error' | 'warning' | 'remark';
    readonly message: string;
    /* the name of the rule that found it, as `CS0219`; a remark that is only a hint; and what it is about being not
       needed (drawn faded) or not to be used any more (struck through) */
    readonly code?: string;
    readonly hint?: boolean;
    readonly unneeded?: boolean;
    readonly deprecated?: boolean;
  }>;
  /* what the status bar says of the language of a file, where it is served: a few words, what they mean, and the menu
     its button opens (its state, version and memory, Restart, and the way to its settings) */
  status: (address: string) => { readonly text: string; readonly title: string; menu: () => MenuEntry[] } | undefined;
  /* What the language service says of a place in a file as it shows now, lines and columns from 1: each is asked only
     where `serves` lists it among the offers, is told the text that shows first, and answers nothing where the text is
     another by the time the answer is there, or the language service says nothing. */
  /* what stands at a place, as plain text */
  describe: (address: string, line: number, column: number) => Promise<{ readonly text: string } | undefined>;
  /* what can be written at a place: each with the text that takes the place of what is from `from` to `to` */
  complete: (address: string, line: number, column: number) => Promise<PageCompleted | undefined>;
  /* where the name at a place is defined, and where it is used, each with the text of its line where that was read */
  definition: (address: string, line: number, column: number) => Promise<readonly PagePlace[]>;
  uses: (address: string, line: number, column: number) => Promise<readonly PagePlace[]>;
  /* Another name for the name at a place, in every file that uses it: the files that change, with the places in each.
     Without `apply` nothing changes; with it they change as one step of the history, all or none. Refused with the
     reason where it cannot be done */
  rename: (address: string, line: number, column: number, to: string, apply: boolean) => Promise<PageRenamed>;
  /* The ways the language service offers at a place: the fixes of what it found there, and other changes of the code
     there, a group with the ways in it. `fix` makes the change of one, by its number and title as listed, as one step
     of the history; refused with the reason where it cannot be done, as where the ways are others by now. */
  fixes: (address: string, line: number, column: number) => Promise<readonly PageFix[]>;
  fix: (address: string, line: number, column: number, id: string, title: string) => Promise<PageRenamed>;
}
/* a way a language service offers at a place: a fix of what it found there, or another change of the code */
export interface PageFix {
  readonly id: string;
  readonly title: string;
  readonly kind: 'fix' | 'change';
  readonly nested?: readonly PageFix[];
}
/* what a rename changes, or would */
export interface PageRenamed {
  readonly files: ReadonlyArray<{ readonly file: string; readonly changes: number }>;
  readonly applied: boolean;
}
/* a place in a file of the project, as a language service names it */
export interface PagePlace {
  readonly file: string;
  readonly line: number;
  readonly column: number;
  readonly text?: string;
}
/* what a language service offers to write at a place */
export interface PageCompleted {
  readonly items: ReadonlyArray<{
    readonly label: string;
    readonly detail?: string;
    readonly insert: string;
    readonly from: { readonly line: number; readonly column: number };
    readonly to: { readonly line: number; readonly column: number };
  }>;
  readonly more: boolean;
}
/* What a tool adds to the page: started once the page shows its project, its windows drawn as the page draws them */
export interface PagePart {
  /* what the part serves the IDE (git storage serves 'git'), and what a part shows of what another serves: a part that
     uses what no part of the page serves is left out of the page, as the Git and Commit tool windows are without git
     storage */
  readonly serves?: string;
  readonly uses?: string;
  /* the kinds whose tools the part is for, as those whose tools debug a program (ide-debug): it is on the page while the
     tool of one of them is there and switched on, and left out while none is */
  readonly forKinds?: (kind: KindInfo) => boolean;
  /* the folder of the tool whose part it is, as the page's source of the tools says it (page-tools.ts) */
  readonly tool?: string;
  start?: (reach: PageReach) => void;
  readonly drawn?: readonly PartDrawn[];
  /* what a part does when the selection, or the part of a tool that was picked, changed */
  readonly follows?: () => void;
  readonly git?: PageGit;
  readonly commit?: PageCommit;
  readonly sharing?: PageSharing;
  readonly problems?: PageProblems;
  readonly toolbox?: PageToolbox;
  readonly links?: PageLinks;
  readonly debug?: PageDebug & { readonly host: HostDebug };
  readonly language?: PageLanguage;
  /* the presence the shared view of a guest draws, of the guest's collaboration */
  guest?: (collaboration: GuestCollaboration) => GuestPresenceOf;
  /* how each kind of item is shared, as the tools this page is given say it, made with what the part hands them */
  readonly formOf?: FormOf;
}

/* ------------------------------------------------------------------------------------------------------------------
   Page to tool side: what a tool set gives the page, each by a tool's folder.
   ------------------------------------------------------------------------------------------------------------------ */

/* a way a tool shows an item in, apart from the text editor */
export type ShownWay = Exclude<DocMode, 'editor'>;

/* A run configuration a tool offers the title bar, as Rider's and IntelliJ's run widget lists them (Peter, 2026-12-20):
   what it is called and its icon, the heading All Configurations lists it under, and what Run, Debug and Stop do. Its
   id stays the same between visits, so that the one a person chose and the ones they ran last are found again. */
export interface RunConfiguration {
  readonly id: string;
  readonly label: string;
  readonly icon: string;
  readonly group: string;
  run: () => void;
  /* where it can be started to be debugged */
  readonly debug?: () => void;
  /* while what it started runs: how it is stopped */
  readonly stop?: (() => void) | undefined;
}
/* the views of a tool set (src/core/loader/client/page-views.ts) */
export interface ToolViews {
  viewOf: (kind: KindName) => Tool | undefined;
  /* the ways a kind shows in, those its own tool shows and after them those other tools add to it; with an item, only
     the ways of the tools added to it (Item.tools) among those that show only where they were added */
  showsOf: (kind: KindName, item?: Item) => readonly ShownWay[];
  /* what draws a way another tool adds to a kind (ToolClient.adds), where it is one; a page whose tools add none says
     nothing */
  addedOf?: (kind: KindName, way: ShownWay, item?: Item) => Tool | undefined;
  /* the folder of the tool that adds a way to a kind, where another tool adds it */
  addedByOf?: (kind: KindName, way: ShownWay, item?: Item) => string | undefined;
  /* the tools a person can add to an item (AddedWay.added), each by its type and the name they add it by; a page whose
     tools add none says nothing */
  addableTo?: (item: Item) => readonly AddableTool[];
  /* of whatever document the tool has: the tool reads its own */
  // oxlint-disable-next-line typescript/no-explicit-any -- one slot holds the form of every tool's own document type, read and written both ways, so no one type fits
  keptOf: (kind: KindName) => KeptView<any> | undefined;
  ownTextOf: (kind: KindName) => boolean;
  textFileOf: (kind: KindName) => string | undefined;
  /* the small picture on the card of an item on a canvas, where its tool draws one of its own */
  thumbOf: (kind: KindName) => (() => VNode) | undefined;
  /* what the tool of a kind shows at the right of the breadcrumbs while an item of it shows on the canvas of a level
     (ToolClient.beside), where it has any; a page whose tools have none says nothing */
  besideOf?: (kind: KindName) => ((props: { item: Item; host: ToolHost }) => VNode | null) | undefined;
  /* the settings of the tool of a kind, where it has any; a page whose tools have none says nothing */
  settingsOf?: (kind: KindName) => readonly ToolSetting[];
  /* the tools without a kind that have settings of their own, as OSM Overpass, each with what it is called and its
     settings, as far as they came; a page whose tools have none says nothing */
  namedTools?: () => readonly NamedSettings[];
  /* the tools without a kind that serve files by their endings, as the language tools, as far as they came */
  servingTools?: (off?: boolean) => readonly ServingTool[];
  /* what the files of those tools look like in the text editor (ToolClient.look), as far as they came, of those the
     project runs none of as well */
  looks?: () => readonly ServedLook[];
  /* what the context menu of an item of a kind offers beside what every item has, where its tool offers more */
  menuOf?: (kind: KindName) => (item: Item, host: ToolHost) => readonly MenuEntry[];
  /* the run configurations the items of a kind offer the title bar, where its tool offers any */
  runsOf?: (kind: KindName) => ((items: readonly Item[], host: ToolHost) => readonly RunConfiguration[]) | undefined;
  /* the kinds other tools offer run configurations for, as far as those tools came */
  runsAddedTo?: () => readonly KindName[];
}
/* a tool a person can add to an item: its type without a version, and its name as they add it */
export interface AddableTool {
  readonly tool: string;
  readonly label: string;
}
/* a tool without a kind that has settings of its own: the name they are kept under, what its row is called, and them */
export interface NamedSettings {
  readonly name: string;
  readonly label: string;
  readonly settings: readonly ToolSetting[];
  /* its folder (data-gis-osm-overpass), where the page knows it */
  readonly tool?: string;
}
/* what the files a tool serves look like: what the tool is called (ToolNamed), their endings and their look */
export interface ServedLook {
  readonly name: string;
  readonly serves: readonly string[];
  readonly look: ToolLook;
}
/* what the Properties say of an item of a kind beside what they say of every item (src/core/loader/client/page-views.ts) */
export interface ToolProperties {
  linkedOf: (item: Item, host: ToolHost) => PropGroup | false;
  propertiesOf: (item: Item, host: ToolHost) => PropGroup | false;
}
/* what keeps a tool from reading a document, by its kind (the reads of each tool's package) */
export type ToolReads = Readonly<Record<string, (document: unknown) => string | undefined>>;
