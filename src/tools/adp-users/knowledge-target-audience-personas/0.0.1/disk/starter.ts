/* What a new target audience personas diagram starts with: a small example everybody can picture, which a person makes
   their own, and the entries most diagrams need, each of which can be renamed or taken away. */
import type { PersonasDocument } from '../document';
import { withShortGuids } from '../../../../../core/platform/ids';

/* the names below stand for ids: each document made from it gets a ShortGuid for each (src/core/platform/ids.ts) */
export const newExampleFile = (): PersonasDocument =>
  withShortGuids<PersonasDocument>(
    {
      topics: [{ id: 'bike', name: 'A shared bike at every station', x: 290, y: 150, color: 'blue', icon: 'target' }],
      personas: [
        { id: 'commuter', name: 'Commuter in a hurry', x: 0, y: 0, color: 'purple' },
        { id: 'visitor', name: 'Visitor for a day', x: 0, y: 132, color: 'orange' },
        { id: 'neighbor', name: 'Lives next to the station', x: 0, y: 264, color: 'teal' },
      ],
      opinions: [
        { id: 'o1', persona: 'commuter', topic: 'bike', name: 'If one is free', color: 'green' },
        { id: 'o2', persona: 'visitor', topic: 'bike', name: 'Curious', color: 'green' },
        { id: 'o3', persona: 'neighbor', topic: 'bike', name: 'Worried', color: 'red' },
      ],
      aspects: [
        { id: 'purpose', of: 'topic', name: 'What it is for' },
        { id: 'changes', of: 'topic', name: 'What it changes' },
        { id: 'about', of: 'persona', name: 'Who they are' },
        { id: 'goals', of: 'persona', name: 'Goals' },
        { id: 'frustrations', of: 'persona', name: 'Frustrations' },
        { id: 'why', of: 'opinion', name: 'Why' },
        { id: 'convince', of: 'opinion', name: 'What would change it' },
      ],
      texts: [
        { of: 'bike', aspect: 'purpose', text: 'The last part of a journey, without a wait.' },
        { of: 'commuter', aspect: 'about', text: 'Takes the same train every working day.' },
        { of: 'commuter', aspect: 'goals', text: 'To be at work on time.' },
        { of: 'neighbor', aspect: 'frustrations', text: 'Bikes that are left on the sidewalk.' },
        { of: 'o1', aspect: 'why', text: 'The bus often leaves just before the train arrives.' },
        { of: 'o3', aspect: 'convince', text: 'A fixed place for the bikes, and somebody to call.' },
      ],
    },
    [
      ...['bike', 'commuter', 'visitor', 'neighbor', 'o1', 'o2', 'o3'],
      ...['purpose', 'changes', 'about', 'goals', 'frustrations', 'why', 'convince'],
    ],
  );

/* What a new one starts with where the agent adds it, to fill it itself: nothing. */
export const newEmptyFile = (): PersonasDocument => ({
  topics: [],
  personas: [],
  opinions: [],
  aspects: [],
  texts: [],
});
