/* What a new Kanban board starts with: the three columns everybody knows, and two items that say how it works. */
import type { KanbanDocument } from '../document';
import { withShortGuids } from '../../../../../core/platform/ids';

/* the names below stand for ids: each document made from it gets a ShortGuid for each (src/core/platform/ids.ts) */
export const newExampleFile = (): KanbanDocument =>
  withShortGuids<KanbanDocument>(
    {
      columns: [
        { id: 'c1', name: 'To do', color: 'muted' },
        { id: 'c2', name: 'Doing', color: 'blue', limit: 3 },
        { id: 'c3', name: 'Done', color: 'green' },
      ],
      lanes: [],
      items: [
        {
          id: 'i1',
          title: 'Write down what has to be done',
          column: 'c1',
          text: 'Drag an **Item** from the Toolbox to where you want it, or double-click in a column.\n\n- [ ] Give it a title\n- [ ] Describe it here\n- [ ] Say who does it',
          tags: ['start'],
        },
        {
          id: 'i2',
          title: 'Drag me to Done',
          column: 'c2',
          text: 'An item moves from column to column as the work goes on. Drag a **Swimlane** from the Toolbox to set apart what belongs together.',
          tags: ['start'],
        },
      ],
    },
    ['c1', 'c2', 'c3', 'i1', 'i2'],
  );

/* What a new one starts with where the agent adds it, to fill it itself: nothing. */
export const newEmptyFile = (): KanbanDocument => ({ columns: [], lanes: [], items: [] });
