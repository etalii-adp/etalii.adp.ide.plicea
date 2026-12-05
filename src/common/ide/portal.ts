/* What a page says of itself before the shell is mounted. The IDE page and the administration portal are drawn by the
   same parts (spec 101, FR-039 to FR-041); what differs between them is said here once, by the page, and asked here
   by the parts. Which storage a page starts with is said on the first element of its page (frame.mjs), where
   connect() reads it. */
import type { connect } from '../../storage';
import type { Language } from '../../tools/language';
import type { MenuEntry } from '../popups';
import type { KeptView, Tool } from './tools/shared';
import type { DocMode, Item, PanelId, PropGroup } from './types';

/* a way a tool shows an item in */
type Shown = Exclude<DocMode, 'editor'>;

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
  /* the gathered views of the page's tools (tools-views.ts) */
  views: {
    viewOf: (kind: string) => Tool | undefined;
    showsOf: (kind: string) => readonly Shown[];
    /* of whatever document the tool has: the tool reads its own */
    keptOf: (kind: string) => KeptView<any> | undefined;
    ownTextOf: (kind: string) => boolean;
    textFileOf: (kind: string) => string | undefined;
  };
  /* what the Properties say of an item of a kind beside what they say of every item (tools-properties.ts) */
  properties: {
    linkedOf: (item: Item) => PropGroup | false;
    propertiesOf: (item: Item) => PropGroup | false;
  };
  /* the languages a text is highlighted as (tools-languages.ts) */
  languages: readonly Language[];
  /* what keeps a tool from reading a document, by its kind (tools-reads.ts) */
  reads: Readonly<Record<string, (document: unknown) => string | undefined>>;
  /* the menus of the title bar as this page has them, from the ones the shell knows: a page leaves out or adds what
     is of it alone. Without it they are the shell's. */
  menus?: (menus: Record<string, MenuEntry[]>) => Record<string, MenuEntry[]>;
  /* the menu of an item in the Explorer as this page has it, from the one the shell knows */
  itemMenu?: (item: Item, menu: MenuEntry[]) => MenuEntry[];
  /* what the page does once its person signed out, where it has a sign-in of its own; without it the page goes to
     the login page */
  signedOut?: () => void;
}

/* what the page said; a part asks it when it draws, which is after the page said it */
export let portal: Portal;
export const says = (said: Portal): void => void (portal = said);
