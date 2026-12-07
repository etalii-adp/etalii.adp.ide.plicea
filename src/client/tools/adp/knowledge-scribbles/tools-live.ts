/* What a drawing tells the others of the object it is drawing meanwhile (spec 102, FR-015): the object as the line its
   file would hold it in, which the page carries without reading it, and the object back from such a line. */
import { lineOfObject, objectOfLine } from '../../../../service/tools/adp/knowledge-scribbles/disk/tools-disk';
import type { ScribblesObject } from './tools-document';

/* the line of an object that is being drawn; null where none is */
export const liveLine = (object: ScribblesObject | undefined): string | null => (object ? lineOfObject(object) : null);
/* the object another is drawing, from its line; none where the line is not one */
export function liveOf(line: string | undefined): ScribblesObject[] {
  const object = line ? objectOfLine(line) : undefined;
  return object ? [object] : [];
}
