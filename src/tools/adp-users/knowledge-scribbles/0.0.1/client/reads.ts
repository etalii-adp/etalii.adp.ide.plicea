/* What keeps the tool of Scribbles from reading a drawing that the form on disk read: a shape of a primitive the tool
   has not. The tool draws every type of object the file holds, and a document is never drawn in part. */
import { notesOf } from '../../../../../core/platform/client/reading-notes';
import type { Fault } from '../../../../../core/platform/client/reading';
import type { ScribblesDocument, ScribblesObject } from '../document';
import { primitiveOf } from '../../../../libraries/library-shapes/0.0.1/public';

/* what keeps one object from being drawn */
function kept(object: ScribblesObject): Fault | undefined {
  if (object.type === 'shape' && !primitiveOf(object.primitive)) {
    return `the object "${object.id}" is a shape of the primitive "${object.primitive}", which Scribbles does not have`;
  }
  return undefined;
}

/* document is what the form on disk read: what is wrong with a file is said there, and is no matter here */
export const reads = (document: unknown): Fault | undefined => {
  const objects = (document as Partial<ScribblesDocument> | null)?.objects ?? [];
  for (const object of objects) {
    const fault = kept(object);
    if (fault) {
      return fault;
    }
  }
  return notesOf(document as Readonly<Record<string, unknown>>);
};
