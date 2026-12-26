/* What a host of a collaboration is given, and how long and how often things may be. */
import type { Crumb, Doing, Participant, SharedItem, SharedTool } from '../protocol';
import type { Shared, SharedForm } from '../../../platform/service/sharing';
import type { DocumentIdentity } from '../../../platform/adp-file';
import type { SharedFindings } from '../findings';

/* how long a link can be used to join, in minutes (FR-022) */
export const LINK_TIMES = [15, 60, 8 * 60, 24 * 60] as const;
export const DEFAULT_LINK_MINUTES = 60;
/* the most guests besides the host (FR-035) */
export const MOST_GUESTS = 10;
/* how long a participant that is away stays before it is gone (spec, edge cases) */
export const AWAY_MS = 60_000;
/* how often a guest's presence is taken, at most (research R6) */
export const PRESENCE_PER_SECOND = 30;
/* how many questions of one guest are answered at once */
export const MOST_ASKING = 16;
/* the wait before a wrong code is answered: doubling from this, to the most (FR-025) */
export const FIRST_WAIT_MS = 500;
export const MOST_WAIT_MS = 60_000;

export interface Link {
  code: string;
  access: 'edit' | 'look';
  until: number;
  ended: boolean;
}

/* a participant as the host keeps it: what the others know, and what only the host does */
export interface Kept extends Participant {
  peer: string;
  user: string;
  link: string;
  doing: Doing;
  heardAt: number;
  awaySince?: number;
  /* the documents of a shared hierarchy this one was sent */
  sent: Set<string>;
}

/* what the host's page hands a collaboration of one document */
export interface DocSide {
  /* how the document is shared: a drawing, a mind map (forms.ts) */
  form: SharedForm;
  /* the document as it is now, as its objects, with what identifies it; undefined where it cannot be read */
  drawing: () => { identity: DocumentIdentity; drawing: Shared } | undefined;
  /* writes the document for the collaboration: as no command of the history (research R8) */
  write: (drawing: Shared) => Promise<void>;
}
/* What the host's page hands a collaboration of a hierarchy (an area or a group and what is under it): the items a
   guest sees, and each document of them, by the id of its item; undefined where it is not shared, or is on its way. */
export interface ScopeSide {
  items: () => SharedItem[];
  doc: (id: string) => DocSide | undefined;
}
/* what the host's page hands a collaboration: one document, or a hierarchy (scope) */
export type HostSide = (DocSide | { scope: ScopeSide }) & {
  /* the names and kinds of the path to the document, or to the item whose hierarchy is shared, from the root
     (FR-007) */
  trail: () => Crumb[];
  /* The version of the tool the host's project makes the documents of each kind that is shared with, where the page
     knows it: a guest is told before it is welcomed and whenever one is another, and takes no part with a page that
     has another version of one of them (toolsNow). */
  tools?: () => readonly SharedTool[];
  /* What a guest asks of a document that is shared, which it looks at and which is no part of the document: the answer of
     a call of a tool that is only looked at, or the bytes of a file the document shows (asks.ts of collaborate). A
     guest that may only look asks as well, since nothing changes. The text of the answer, or an Error with the sentence
     the guest is told. */
  asked?: (name: string, args: string, doc?: string) => Promise<string>;
  /* what the checks of the host's project found in what is shared, where the page knows it: a guest is told once it is
     welcomed, and whenever it is another (findingsNow) */
  findings?: () => SharedFindings | undefined;
  /* the time now, in milliseconds; a test moves it on */
  now?: () => number;
  /* waits a while; a test does not wait */
  wait?: (ms: number) => Promise<void>;
};

export const MESSAGES = {
  link: 'This link is not valid. Ask for a new one.',
  version: 'This link was made by another version of Plicea. Open it again once both are the same version.',
  full: 'The collaboration is full.',
  look: 'You can only look at this document.',
};
