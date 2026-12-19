import { type SurfaceNode } from '../../format/model';

export interface HierarchySurfaceTrailProps {
  /** The document's title, which leads back to the whole page. */
  title: string;
  /** The levels down to the one the selection stands in, from the top down; empty for none. */
  path: readonly SurfaceNode[];
  /** The level that is the page's left edge, empty for the whole page, or null while the page shows what is inside it. */
  focused: string | null;
  onFocus: (id: string) => void;
}
