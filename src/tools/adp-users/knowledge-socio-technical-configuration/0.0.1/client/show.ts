/* What the Show panel of a socio-technical configuration says and does: what is searched for, which rings show, which
   segments, rings and states are ghosted, and how its corner makes it larger and smaller. */
import { type DeepReadonly, follow, take } from '../../../../../core/client/portal/tool/kit';
import type { ConfigDocument } from '../document';
import { counted } from '../format/words';
import { type Looking, narrowed } from './looking';
import type { ConfigDrawn, ConfigState } from './use-config';

/* the least it can be made */
const LEAST = { width: 220, height: 160 } as const;

/** What the press on its corner does: it stands on the bottom left, so its top right corner is what moves. */
export const resizing =
  ({ looking, look }: Pick<ConfigState, 'looking' | 'look'>) =>
  (event: PointerEvent): void => {
    if (event.button) {
      return;
    }
    take(event);
    event.preventDefault();
    const { panel } = looking;
    follow(event, event.currentTarget as HTMLElement, {
      move: (dx, dy) => {
        look({
          panel: {
            open: true,
            width: Math.max(LEAST.width, panel.width + dx),
            height: Math.max(LEAST.height, panel.height - dy),
          },
        });
      },
    });
  };

/** How an element is marked, each by how it looks and what it says. */
export const MARKS: ReadonlyArray<readonly [look: string, shows: string, says: string]> = [
  ['sh', 'Bold', 'Shared by two topics or more'],
  ['need', 'Italic', 'Needed, not in place'],
  ['strain', 'Amber', 'Under strain'],
  ['lk', 'Marked', 'Looks like another element'],
];

/** What shows of a configuration, in a sentence. */
export function shownSaid(doc: DeepReadonly<ConfigDocument>, looking: Looking, drawn: ConfigDrawn): string {
  const shared = doc.elements.filter(one => one.topics.length > 1).length;
  return narrowed(looking)
    ? `${drawn.alive.size} of ${counted(doc.elements.length, 'element')} and ${drawn.topics.size} of ${counted(doc.topics.length, 'topic')} stay`
    : `${counted(doc.topics.length, 'topic')}, ${counted(doc.elements.length, 'element')}, ${shared} of them shared`;
}
/** Nothing searched for and nothing ghosted. */
export const CLEAR: Pick<Looking, 'search' | 'ghosted' | 'states'> = {
  search: '',
  ghosted: new Set(),
  states: new Set(),
};
