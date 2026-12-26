/* What the functions Scribbles offers the agent share (agent.ts, changes.ts): the document they change, an object found by
   its id, and what a change answers. */
import type { DocumentIdentity } from '../../../../../ide/ide-hierarchy/0.0.1/service/public';
import type { ScribblesDocument, ScribblesObject } from '../../document';

export interface Doc {
  identity: DocumentIdentity;
  drawing: ScribblesDocument;
}
export type Args = Readonly<Record<string, unknown>>;

export const round = (value: number): number => Math.round(value * 10) / 10;
export const objectOf = (drawing: ScribblesDocument, id: string): ScribblesObject => {
  const found = drawing.objects.find(one => one.id === id);
  if (!found) {
    throw new Error(
      `The drawing has no object ${id}. Its objects are: ${drawing.objects.map(one => one.id).join(', ') || 'none yet'}.`,
    );
  }
  return found;
};
export const OBJECTS = {
  type: 'array',
  items: { type: 'string' },
  minItems: 1,
  description: 'The ids of the objects.',
} as const;

/* the drawing after a change, and the document it is part of */
export const changed = (
  before: Doc,
  drawing: ScribblesDocument,
  said: string,
  label: string,
): { document: Doc; said: string; label: string } => ({
  document: { identity: before.identity, drawing },
  said,
  label,
});
