/* What a tool's folder declares of itself to the service, in its service/tool.ts (etalii.adp spec 110, FR-022): how a
   collaboration shares its document, and how its document holds items of its own. Typed, so that a mistake in its
   shape is a type error, and gathered by tools.mjs from the file alone. The reader of its folder that reads with a
   parser for Node is its disk/html.ts, gathered by its being there, so that what a collaboration takes in holds
   no parser for Node. */
import type { SharedForm } from '../../core/storage/collaborate/forms';
import type { InsideForm } from './inside';

export interface ToolService {
  readonly collaborate?: SharedForm | readonly SharedForm[];
  readonly inside?: InsideForm<any>;
}
