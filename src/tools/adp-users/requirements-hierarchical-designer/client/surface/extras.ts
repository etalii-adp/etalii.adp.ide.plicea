/* What the page a surface is drawn in adds to every box, beside what the surface itself knows: a mark after a node's
   title, as the icon of a node that is linked with items of other documents, and what a box says of others who work
   on the same document. Handed down as a context, so that the parts between the surface and a box carry nothing. */
import { createContext, type ComponentChildren } from 'preact';
import { useContext } from 'preact/hooks';
import type { SurfaceNode } from '../../format/model';

export interface SurfaceExtras {
  /* drawn after the title of a node */
  mark?: (node: SurfaceNode) => ComponentChildren;
  /* the colour of another person who has the node selected, or nothing */
  held?: (node: SurfaceNode) => string | undefined;
}

export const Extras = createContext<SurfaceExtras>({});
export const useExtras = (): SurfaceExtras => useContext(Extras);
