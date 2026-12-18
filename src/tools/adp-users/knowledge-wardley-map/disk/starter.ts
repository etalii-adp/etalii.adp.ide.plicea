/* What a new Wardley map starts with: a small document that shows what the tool is for, which a person makes their
   own. */
import type { WardleyDocument } from '../document';

export const newExampleFile = (): WardleyDocument => ({
  components: [
    { name: 'User', visibility: 0.96, evolution: 0.5, user: true },
    { name: 'What the user needs', visibility: 0.8, evolution: 0.5 },
    { name: 'Capability', visibility: 0.58, evolution: 0.32, evolving: 0.52 },
    { name: 'Component', visibility: 0.36, evolution: 0.66 },
    { name: 'Utility', visibility: 0.12, evolution: 0.9 },
  ],
  needs: [
    [0, 1],
    [1, 2],
    [1, 3],
    [2, 3],
    [3, 4],
  ],
});

/* What a new one starts with where the agent adds it, to fill it itself: no component and no need. */
export const newEmptyFile = (): WardleyDocument => ({ components: [], needs: [] });
