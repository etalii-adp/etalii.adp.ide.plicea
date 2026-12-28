/* What a page says of itself before the shell is mounted. The IDE page and the administration portal are drawn by the
   same parts (spec 101, FR-039 to FR-041); what differs between them is said here once, by the page, and asked here
   by the parts. Which storage a page starts with is said on the first element of its page (frame.mjs), where
   connect() reads it. */
import type { Storage } from '../../../../storage';
import type { connect } from '../../connect';
import type { HostAdministration, HostCollaborate } from '../../../contract/contract';
import type { PageFollowing, PagePart, ToolProperties, ToolReads, ToolViews } from '../../../contract/page-parts';
import type { Language } from '../../../../platform/client/language';
import type { MenuEntry } from '../../dialogs/popups';
import type { SettingsSection } from '../../settings/use-fetch';
import type { Item, PanelId } from '../types';
import type { LentImports } from '../../../../loader/package-said';

/* a version of a tool the project runs that the page did not come with: its tool, its version, and the files of its
   package for the pages (layers.proto, ToolVersion) */
export interface LoadedFiles {
  readonly tool: string;
  readonly version: string;
  readonly client: string;
  readonly style: string;
  /* what its code takes of what the page lends (src/core/loader/loaded.ts), where its package says so */
  readonly clientImports?: LentImports | undefined;
  /* what its package holds, as a hash of its files: another where the package changed at the same version */
  readonly hash?: string | undefined;
}

export interface Portal {
  /* true where the page shows the one project its storage has, and has no other page for projects; without it the
     page opens the project the visit remembers, or the one that was open last */
  single?: boolean;
  /* the storage in the page that the page starts with where no program served it, where that is not the example of
     the user portal */
  inPage?: Parameters<typeof connect>[0];
  /* the tool windows there are, in the order a menu names them */
  panels: readonly PanelId[];
  /* whether a level shows as a canvas */
  canvas: boolean;
  /* the gathered views of the page's tools (src/core/loader/client/page-views.ts) */
  views: ToolViews;
  /* what the Properties say of an item of a kind beside what they say of every item (src/core/loader/client/page-views.ts) */
  properties: ToolProperties;
  /* the languages a text is highlighted as (the languages of each tool's package) */
  languages: readonly Language[];
  /* brings the languages where they come when a page first highlights a file, and draws the page again once they came:
     nothing where they are here */
  languagesReady?: () => Promise<void> | undefined;
  /* how a text is highlighted as one of its languages, as HTML: the code designer's (src/tools/base/library-designers/0.0.1/code/),
     handed by the page's entry point, as the core imports no tool (etalii.adp spec 116, FR-041); a page that hands none
     shows the text plain */
  highlight?: (source: string, language?: Language) => string;
  /* what keeps a tool from reading a document, by its kind (the reads of each tool's package) */
  reads: ToolReads;
  /* the menus of the title bar as this page has them, from the ones the shell knows: a page leaves out or adds what
     is of it alone. Without it they are the shell's. */
  menus?: (menus: Record<string, MenuEntry[]>) => Record<string, MenuEntry[]>;
  /* the menu of an item in the Explorer as this page has it, from the one the shell knows */
  itemMenu?: (item: Item, menu: MenuEntry[]) => MenuEntry[];
  /* the administration portal's own store and what an administrator does to an account, where the page is that portal
     (contract.ts, HostAdministration) */
  administration?: HostAdministration;
  /* what the page does once its person signed out, where it has a sign-in of its own; without it the page goes to
     the login page */
  signedOut?: () => void;
  /* The shared view of a collaboration (spec 102, FR-005 to FR-009): the storage it was given, which holds the
     shared drawing alone; what its tools ask of the collaboration; and that the page shows the canvas, the Toolbox,
     the Properties, a breadcrumb that leads nowhere and the theme, and nothing else of the IDE. */
  storage?: () => Storage;
  /* What the Settings dialog shows here, where it is less than everything: its pages, and the levels its changes can
     be kept at (layered.ts), from the least specific to the most. The administration portal sets the host instance
     alone, for every person of the user portal. */
  settings?: {
    pages: readonly string[];
    levels: ReadonlyArray<'host' | 'user' | 'workspace' | 'project'>;
    /* pages of the page's own that draw their fields themselves and keep them in their own way, each with what OK
       does with them */
    sections?: () => readonly OwnSettings[];
  };
  collaborate?: HostCollaborate;
  /* who looks where in the hierarchy the shared view shows, and where a page that follows another is led */
  whereabouts?: PageFollowing;
  guest?: boolean;
  /* whether an item opens in the document area; without it every item does. The shared view of a hierarchy opens the
     items the host shares, and not the ones above or between them. */
  opens?: (item: Item) => boolean;
  /* what the tools add to the page itself (the parts of each tool's package, etalii.adp spec 113): git storage's windows */
  parts?: readonly PagePart[];
  /* takes in the versions of tools the project runs that the page did not come with (tools-loaded.ts), and answers
     whether what it shows changed; a page without it shows the tools it came with */
  loadTools?: (versions: readonly LoadedFiles[]) => Promise<boolean>;
  /* brings the code of the tools of kinds the page has not loaded yet (src/core/loader/client/shown.ts), and answers once it
     is here; a page without it has every tool's code at once */
  loadKinds?: (kinds: Iterable<string>) => Promise<boolean>;
  /* called each time the code of a tool a part asked for came, so that what shows is drawn again */
  onToolArrived?: (listener: () => void) => void;
  /* What the page says where the computer of the program has no git it can run (git-missing.ts): without it, that the
     administrator sets it right. */
  gitMissing?: (why: string) => void;
}

/* a page of the Settings dialog that a page draws itself (dialog.tsx, SettingsSection), and what OK does with what its
   fields hold */
export interface OwnSettings {
  section: SettingsSection;
  accept?: (form: HTMLElement) => void;
}

/* what the page said; a part asks it when it draws, which is after the page said it */
let current: Portal;
export const pagePortal = (): Portal => current;
/* the same where the page may not have said itself yet */
export const portalIfSaid = (): Portal | undefined => current;
export const says = (said: Portal): void => void (current = said);
