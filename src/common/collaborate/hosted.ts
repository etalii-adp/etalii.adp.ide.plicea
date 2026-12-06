/* The collaborations of the IDE page (spec 102), on its content store: a document is read as the page holds it and
   written for a collaboration, which keeps no command of the history (research R8). The connection is loaded the
   first time a collaboration starts, so a page that shares nothing never loads it. */
import type { ScribblesDocument } from '../../storage/collaborate/host';
import { byId } from '../ide/model';
import { repaint } from '../ide/repaint';
import { personal } from '../../storage';
import { act, project, storage } from '../ide/storage';
import type { Item } from '../ide/types';
import { connectingFor, Hostings, sharedViewFor, type Page } from './session';

/* the address of the shared view beside the page of the IDE (src/collaborate/), where the storage names none */
const SHARED_VIEW = '../collaborate/';
/* how this page connects now: its address, the person's settings, the deployment's, the defaults (R11) */
const connectingNow = () =>
  connectingFor(location.search, personal.get().collaborate, storage.identity.collaborateDefaults);

export const ide: Page = {
  doc: item => project.content.doc<ScribblesDocument>(item) as ScribblesDocument | null | undefined,
  write: async (item: Item, doc) => {
    await project.content.settled(item);
    await act(project.content.write(item, doc, undefined, true));
  },
  now: item => byId(item.id),
  onArrive: listener => project.content.onArrive(listener),
  repaint: () => repaint('editor', 'explorer', 'properties'),
  wire: async room => (await import('../../storage/collaborate/channel')).wireOf(room, connectingNow()),
  /* the shared view, with the relays this page meets its guests at */
  sharedView: () =>
    sharedViewFor(new URL(storage.identity.sharedView || SHARED_VIEW, location.href).href, connectingNow()),
};

export const hostings = new Hostings(ide);

/* The host changed a shared document: the collaboration carries it out as a step of the host's and writes it.
   Answers false where the document is not shared, and it is written as any other. */
export async function changedShared(item: Item, doc: unknown, label: string): Promise<boolean> {
  const hosting = hostings.of(item);
  if (!hosting) return false;
  await hosting.collaboration.hostChanged(doc as ScribblesDocument, label);
  return true;
}
