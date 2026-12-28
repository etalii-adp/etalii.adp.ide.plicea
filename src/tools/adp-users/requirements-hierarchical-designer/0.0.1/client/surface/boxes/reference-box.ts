import type { SurfaceNode, SurfaceReference } from '../../../format/model';

export interface ReferenceBoxProps {
  /** The reference as the text writes it: "[REQ-0002]". */
  written: string;
  /** The node it names, or undefined when it names none. */
  target: SurfaceNode | undefined;
  /** Shows the target; absent for a reference that names none. */
  onReveal: (targetId: string) => void;
}

/* what ReferenceText shows and does, for its template */
export function useReferenceText(props: {
  text: string;
  references: readonly SurfaceReference[];
  nodeOf: (id: string) => SurfaceNode | undefined;
  onReveal: (targetId: string) => void;
}): { parts: Array<string | { written: string; targetId: string; at: number }>; at: number } {
  const { text, references } = props;
  const parts: Array<string | { written: string; targetId: string; at: number }> = [];
  let at = 0;
  for (const reference of [...references].sort((a, b) => a.start - b.start)) {
    if (reference.start < at || reference.start + reference.length > text.length) {
      continue;
    }
    parts.push(text.slice(at, reference.start));
    parts.push({
      written: text.slice(reference.start, reference.start + reference.length),
      targetId: reference.targetId,
      at: reference.start,
    });
    at = reference.start + reference.length;
  }
  parts.push(text.slice(at));
  return { parts, at };
}
