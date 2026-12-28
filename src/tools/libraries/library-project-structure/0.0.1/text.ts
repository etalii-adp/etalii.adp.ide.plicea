/* The text of a canvas, as the agent and Link read and write it: that of its form on disk, refused where it holds no
   canvas. */
import type { TextForm } from '../../../../core/platform/disk';
import type { StructureDocument } from './document';
import { isStructureDocument } from './figures/objects';
import { emptyCanvas } from './disk/public';

/** What a text is refused for that holds no canvas. */
export const NO_CANVAS = 'A project structure has elements and the relations between them.';

export const textFormOf = (
  text: TextForm<StructureDocument>,
): { read: (source: string) => StructureDocument; write: (document: StructureDocument, was?: string) => string } => ({
  read: (source: string): StructureDocument => {
    const doc: unknown = source.trim() ? text.read(source) : emptyCanvas();
    if (!isStructureDocument(doc)) {
      throw new Error(NO_CANVAS);
    }
    return doc;
  },
  write: text.write,
});
