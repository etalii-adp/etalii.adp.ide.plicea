import type { SurfaceModel } from '../../../format/model';
import type { HierarchyIndex } from '../columns/layout';

export interface ConfirmDeleteProps {
  /** The question the definition words, or empty while nothing is being deleted. */
  question: string;
  onConfirm: () => void;
  onCancel: () => void;
}

/**
 * How much concerns a node a delete would take (the count of a delete's `confirm`): what is nested directly in it, the
 * notes about it or naming it, and the other nodes whose texts name it. A note or a node counts once, however often
 * it names the node; the names are the model's references, so the page needs no syntax of a designer's own.
 */
export function deleteCount(model: SurfaceModel, index: HierarchyIndex, nodeId: string): number {
  const names = (references: ReadonlyArray<{ targetId: string }>) =>
    references.some(reference => reference.targetId === nodeId);
  const children = index.children.get(nodeId)?.length ?? 0;
  const notes = model.notes.filter(note => note.aboutId === nodeId || names(note.references)).length;
  const texts = model.nodes.filter(node => node.id !== nodeId && names(node.references)).length;
  return children + notes + texts;
}
