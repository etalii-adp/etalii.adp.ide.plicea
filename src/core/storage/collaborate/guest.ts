/* A collaboration at a guest (spec 102, contracts/protocol.md): it takes messages from the host's peer alone, whose key
   is in the link, and answers no other (research R3). It holds the drawing as the host last sent it, with what this
   page drew and the host has not answered yet laid over it, and tells the page what changed. Nothing here draws or
   knows a network: it speaks through a Wire. */
import type { Shared, SharedForm } from '../../platform/service/sharing';
import type { DocumentIdentity } from '../../platform/adp-file';
import type { Access, Crumb, Doing, EndedWhy, Participant, RefusedCode, SharedItem } from './protocol';
import type { SharedFindings } from './findings';
import type { Change } from './patch';
import type { Lack } from './guest/lacking';

/* how often this page's presence is sent, at most (research R6) */
export const PRESENCE_MS = 1000 / 30;

/* what the guest's page is told */
export interface GuestEvents {
  /* a document as it is to be shown now, as its objects, what identifies it (its id is its item's), and how it is
     shared */
  drawing?: (drawing: Shared, identity: DocumentIdentity, form: SharedForm) => void;
  /* the items of a shared hierarchy, as the host has them now: first with the welcome, then whenever they change */
  items?: (items: readonly SharedItem[]) => void;
  /* the labels of this page's own Undo and Redo of one document of a shared hierarchy */
  docLabels?: (doc: string, labels: { undo: string; redo: string }) => void;
  roster?: (participants: readonly Participant[]) => void;
  presence?: (by: string, doing: Doing) => void;
  access?: (access: Access) => void;
  trail?: (trail: readonly Crumb[]) => void;
  labels?: (labels: { undo: string; redo: string }) => void;
  /* what the checks of the host's project found in what is shared, all of it each time */
  findings?: (found: SharedFindings) => void;
  refused?: (code: RefusedCode, message: string) => void;
  /* What is shared is of kinds this page has no tool for, told once for each before any of it is shown: the page may
     ask the host for the tools (TOOL) and then for the welcome anew (GuestCollaboration.again). A page that does not
     take them in is not told, and what it cannot show is refused. */
  lacks?: (lacking: readonly Lack[]) => void;
  ended?: (why: EndedWhy) => void;
  /* the version of the tool this page makes the documents of a kind with, where it has one: the host says its own
     before it welcomes, and a page that has another takes no part (refused, 'version') */
  runs?: (kind: string) => string | undefined;
}

export const ENDED_WORDS: Record<EndedWhy, string> = {
  stopped: 'The host ended the collaboration.',
  disconnected: 'The host ended your part in the collaboration.',
  deleted: 'The document was deleted by the host.',
  unreadable: 'The document can no longer be read at the host.',
  away: 'The host has been away too long; the collaboration ended.',
};

/* a document this page holds: as the host last sent it, what identifies it, how it is shared, and what this page
   changed that the host has not answered yet, by the id it was sent with */
export interface Held {
  confirmed: Shared;
  identity: DocumentIdentity;
  form: SharedForm;
  pending: Map<number, Change>;
}
