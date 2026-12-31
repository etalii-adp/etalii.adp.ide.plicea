/* What the legend of a path dependency graph says of its lines, and how its corner makes it larger and smaller. */
import { follow, take } from '../../../../../core/client/portal/tool/kit';
import type { PathState } from './use-path';

/** The lines, each by how it looks and what it says. */
export const LINES: ReadonlyArray<readonly [look: string, says: string]> = [
  ['main', 'The main path, as the values have it'],
  ['main future', 'The main path, still to come'],
  ['opens', 'The door opens'],
  ['ajar', 'It opens a little'],
  ['shut', 'It stays shut: the gravity is too strong'],
];
/* the least it can be made */
const LEAST = { width: 200, height: 110 } as const;

/** What the press on its corner does: it stands on the bottom left, so its top right corner is what moves. */
export const resizing =
  ({ legend, setLegend }: PathState) =>
  (event: PointerEvent): void => {
    if (event.button) {
      return;
    }
    take(event);
    event.preventDefault();
    follow(event, event.currentTarget as HTMLElement, {
      move: (dx, dy) => {
        setLegend({
          width: Math.max(LEAST.width, legend.width + dx),
          height: Math.max(LEAST.height, legend.height - dy),
        });
      },
    });
  };
