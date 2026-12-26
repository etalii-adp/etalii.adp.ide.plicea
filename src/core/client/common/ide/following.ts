/* Where several documents are shared together, as an area with what is under it (spec 102): the Explorer shows beside
   an item who looks at it now, a page that follows another opens the document that one moves to, and the others see
   which document this page shows. A page that shares nothing, or shares one document, has none of it. */
import type { Collaborator } from '../../contract/contract';
import { byId } from './model';
import { pagePortal } from './portal';
import { sharing, sharingShown } from './sharing';
import { state } from './state';
import type { Item } from './types';

/* the collaborations of the page, as its tools are given them (tool-host.ts): the shared view's own, or the host's */
const together = () => pagePortal().collaborate ?? sharing().collaborate;
/* who looks where in them, and where a page that follows another is led */
const following = () => (pagePortal().collaborate ? pagePortal().whereabouts : sharing().whereabouts);
const NOBODY: readonly Collaborator[] = [];
/* the others by the document each looks at, as last told */
let places: ReadonlyMap<string, readonly Collaborator[]> | undefined;

/* the others who look at an item now, as the Explorer shows them */
export const lookingAt = (item: Item): readonly Collaborator[] => places?.get(item.id) ?? NOBODY;

/* follows what changes in the collaborations of the page: the Explorer is drawn again when another moved to another
   document, and a page that follows that one goes there too, opened as open opens it */
export function mountFollowing(open: (item: Item) => void): void {
  following()?.watchAll(() => {
    const now = following()?.places();
    if (now !== places) {
      places = now;
      sharingShown.changed();
    }
    const shown = state.document;
    const to = shown && following()?.leads(shown);
    const item = to ? byId(to) : undefined;
    if (item && item !== shown) {
      open(item);
    }
  });
}

/* the page shows another document: the others see that it does, and a page that follows another who looks elsewhere
   was taken there by hand, so it follows that one no longer */
export function shownNow(item: Item): void {
  const collaborate = together();
  if (following()?.leads(item)) {
    collaborate.follow(item, null);
  }
  collaborate.report(item, { pointer: null, selection: [], live: null });
}
