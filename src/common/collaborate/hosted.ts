/* The collaborations of the IDE page (spec 102), on its content store: a document is read as the page holds it and
   written for a collaboration, which keeps no command of the history (research R8). The connection is loaded the
   first time a collaboration starts, so a page that shares nothing never loads it. */
import type { ScribblesDocument } from '../../storage/collaborate/host';
import { byId } from '../ide/model';
import { repaint } from '../ide/repaint';
import { act, project } from '../ide/storage';
import type { Item } from '../ide/types';
import { connectingOf, Hostings, RELAY_PARAMETER, type Page } from './session';

/* the address of the shared view beside the page of the IDE (src/collaborate/) */
const SHARED_VIEW = '../collaborate/';

export const ide: Page = {
  doc: item => project.content.doc<ScribblesDocument>(item) as ScribblesDocument | null | undefined,
  write: async (item: Item, doc) => {
    await project.content.settled(item);
    await act(project.content.write(item, doc, undefined, true));
  },
  now: item => byId(item.id),
  onArrive: listener => project.content.onArrive(listener),
  repaint: () => repaint('editor', 'explorer', 'properties'),
  wire: async (room, connecting) =>
    (await import('../../storage/collaborate/channel')).wireOf(room, connectingOf(location.search) ?? connecting),
  /* the shared view, at the relay of its own this page meets at, where it names one */
  sharedView: () => {
    const view = new URL(SHARED_VIEW, location.href);
    view.search = '';
    const relay = new URLSearchParams(location.search).get(RELAY_PARAMETER);
    if (relay && connectingOf(location.search)) view.searchParams.set(RELAY_PARAMETER, relay);
    return view.href;
  },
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
