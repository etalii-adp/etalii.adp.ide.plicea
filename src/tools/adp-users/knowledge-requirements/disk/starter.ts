/* What a new item of hierarchical requirements starts with: a small document that shows what the tool is for, which
   a person makes their own. */
import type { RequirementsDocument } from '../document';

export const newExampleFile = (name: string): RequirementsDocument => ({
  requirements: [
    {
      id: 'GOAL-1',
      title: name,
      text: 'What this is for, in one sentence.',
      state: 'Draft',
      children: [
        {
          id: 'REQ-1',
          title: 'The first thing it has to do',
          state: 'Draft',
          priority: 'Must',
          children: [
            { id: 'REQ-1.1', title: 'A part of that which can be checked', state: 'Draft', priority: 'Must' },
            { id: 'REQ-1.2', title: 'Another part of it', state: 'Draft', priority: 'Should' },
          ],
        },
        { id: 'REQ-2', title: 'The second thing it has to do', state: 'Draft', priority: 'Could' },
      ],
    },
  ],
});

/* What a new one starts with where the agent adds it, to fill it itself: no requirement. */
export const newEmptyFile = (): RequirementsDocument => ({ requirements: [] });
