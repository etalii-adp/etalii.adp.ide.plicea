import type { RefObject } from 'preact';
import type { FocusEvent } from '../events';
import { useEffect, useMemo, useRef } from 'preact/hooks';
import type { SurfaceNode } from '../../../format/model';

/** The class of the lookup, by which the field it belongs to knows the focus has not left it. */
export const REFERENCE_LOOKUP = 'hs-reference-lookup';

export interface ReferenceLookupProps {
  /** The levels and entries a reference can name: every node of the document that has a number. */
  candidates: readonly SurfaceNode[];
  /** A node was picked; its number is what the reference writes. */
  onPick: (number: string) => void;
  /** Escape: back to the text, with what was typed kept. */
  onClose: () => void;
  /** The focus left both the lookup and its field. */
  onLeave: (event: FocusEvent) => void;
}

/* what ReferenceLookup shows and does, for its template */
export function useReferenceLookup(props: ReferenceLookupProps): {
  ref: RefObject<HTMLDivElement | null>;
  items: Array<{ id: string; label: string }>;
} {
  const { candidates } = props;
  const ref = useRef<HTMLDivElement>(null);
  const items = useMemo(
    () => candidates.map(node => ({ id: node.number, label: `${node.number} ${node.title}` })),
    [candidates],
  );

  useEffect(() => {
    ref.current?.querySelector<HTMLInputElement>('input')?.focus();
    // Opened near the page's bottom edge, it would stand below what the page shows.
    ref.current?.scrollIntoView({ block: 'nearest' });
  }, []);
  return { ref, items };
}
