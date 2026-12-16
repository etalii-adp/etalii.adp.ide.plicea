/* How a change of a score is saved (etalii.adp spec 120, FR-035, FR-036): music is often written in one file and
   included by another, so one edit can change the score's own text and files it includes beside it at once. They are
   saved as one command over the versions they were read as, one step of Undo, and refused whole, with nothing
   written, where any of them changed meanwhile. */
import type { Item, ToolHost } from '../../../../core/client/common/tool/kit';

/* a file beside the score that a change rewrites: the level whose folder it is in, its path from there, its new text
   and the version it was read as */
export interface BesideText {
  readonly owner: Item;
  readonly path: string;
  readonly text: string;
  readonly version: string;
}

/* saves the score's own text (where it changed) and the files beside it, as one command; answers their versions in that
   order */
export const saveScore = (
  host: ToolHost,
  item: Item,
  own: { readonly text: string; readonly version: string } | undefined,
  beside: readonly BesideText[],
  label: string,
): Promise<readonly string[]> => host.hierarchy.saveFiles([...(own ? [{ item, ...own }] : []), ...beside], label);
