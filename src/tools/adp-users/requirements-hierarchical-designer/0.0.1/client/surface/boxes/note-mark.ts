import type { SurfaceNote } from '../../../format/model';
import type { HierarchySurfaceDefinition } from '../definition';
import { present } from '../../../../../../../core/platform/present';

/** The icon a node shows for its open notes, and what its tooltip says; null when it has none. */
export interface NoteMark {
  icon: string;
  count: number;
  label: string;
}

/**
 * The mark of the open notes about `ids`: the kind's own icon for one, the declared icon for several, nothing for none.
 * A resolved note is not counted; it has been answered.
 */
export function noteMarkOf(
  notes: readonly SurfaceNote[],
  ids: ReadonlySet<string>,
  definition: HierarchySurfaceDefinition,
): NoteMark | null {
  const open = notes.filter(note => !note.resolved && ids.has(note.aboutId));
  if (open.length === 0) {
    return null;
  }
  if (open.length === 1) {
    const only = present(open[0], 'open[0]');
    return {
      icon: definition.noteIcons[only.kind] ?? definition.severalNotesIcon,
      count: 1,
      label: `${only.kind}: ${only.text}`,
    };
  }
  return {
    icon: definition.severalNotesIcon,
    count: open.length,
    label: `${open.length} open ${definition.notes.words.list.toLowerCase()}`,
  };
}
