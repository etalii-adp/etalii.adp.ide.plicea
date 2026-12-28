/* What closes the documents that use a tool the page lets go of (layered.ts, when a tool is switched off, taken out of
   the folder of Plicea's own tools or loaded in another version): the document area says how, as it mounts, so that
   what follows the levels does not import the document area. */
import type { DocMode, Item } from '../types';

/* whether a document uses what goes, by its item and the way it shows in now */
export type Uses = (item: Item, way: Exclude<DocMode, 'editor'> | undefined) => boolean;
let closer: ((uses: Uses) => boolean) | undefined;
/* says how the documents are closed: the document area, once */
export function closeDocumentsWith(close: (uses: Uses) => boolean): void {
  closer = close;
}
/* closes every open document that uses what goes; answers whether any was open */
export const closeDocumentsOf = (uses: Uses): boolean => closer?.(uses) ?? false;
