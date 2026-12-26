/* The collaborations of the IDE page (spec 102), on what the page hands the part (SharedPage, reach.ts): a document is
   read as the page holds it and written for a collaboration, which keeps no command of the history (research R8). */
import type { Item } from '../../../../../core/client/common/tool/kit';
import { Hostings } from './hostings';
import { sharedPage } from './reach';

let made: Hostings | undefined;
/* the collaborations of this page, made at their first use, once the page started the part */
export const hostings = (): Hostings => (made ??= new Hostings(sharedPage()));
/* The host changed a shared document: the collaboration carries it out as a step of the host's and writes it.
   Answers false where the document is not shared, and it is written as any other. */
export async function changedShared(item: Item, doc: unknown, label: string, from?: unknown): Promise<boolean> {
  const hosting = hostings().of(item);
  if (!hosting) {
    return false;
  }
  await hosting.collaboration.hostChanged(doc, label, item.id, from);
  return true;
}
