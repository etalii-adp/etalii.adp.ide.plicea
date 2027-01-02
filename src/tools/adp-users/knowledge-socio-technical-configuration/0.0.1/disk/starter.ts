/* What a new socio-technical configuration starts with: two things many households think about, each with a wheel of
   its own, and what both rest on, which a person makes their own. */
import type { ConfigDocument } from '../document';
import { withShortGuids } from '../../../../../core/platform/ids';
import { TEMPLATE_NAMES, TEMPLATE_RINGS, TEMPLATE_SEGMENTS } from './template';

const rings = (): Pick<ConfigDocument, 'rings' | 'segments'> => ({
  rings: TEMPLATE_RINGS.map(ring => ({ ...ring })),
  segments: TEMPLATE_SEGMENTS.map(segment => ({ ...segment })),
});

/* the names below stand for ids: each document made from it gets a ShortGuid for each (src/core/platform/ids.ts) */
export const newExampleFile = (): ConfigDocument =>
  withShortGuids<ConfigDocument>(
    {
      ...rings(),
      topics: [
        { id: '@car', name: 'Electric car', color: 'blue' },
        { id: '@solar', name: 'Rooftop solar', color: 'yellow' },
      ],
      elements: [
        {
          id: '@e1',
          name: 'Room on the street cable',
          in: '@infrastructure',
          state: 'strained',
          topics: ['@car', '@solar'],
        },
        { id: '@e2', name: 'A charge point at the door', in: '@infrastructure', state: 'needed', topics: ['@car'] },
        { id: '@e3', name: 'A roof that faces the sun', in: '@infrastructure', state: 'present', topics: ['@solar'] },
        { id: '@e4', name: 'Grants and cheap loans', in: '@finance', state: 'present', topics: ['@car', '@solar'] },
        { id: '@e5', name: 'Enough installers', in: '@maintenance', state: 'strained', topics: ['@car', '@solar'] },
        { id: '@e6', name: 'Charging when the sun shines', in: '@use', state: 'needed', topics: ['@car', '@solar'] },
        { id: '@e7', name: 'What you get for power you feed in', in: '@rules', state: 'strained', topics: ['@solar'] },
        { id: '@e8', name: 'Who can afford to take part', in: '@norms', state: 'strained', topics: ['@car', '@solar'] },
        { id: '@e9', name: 'Climate targets', in: '@world', state: 'present', topics: ['@car', '@solar'] },
      ],
      alike: [
        {
          id: '@a1',
          a: '@e2',
          b: '@e3',
          why: 'Both need a place of your own to put it, which a tenant or an apartment does not have.',
        },
      ],
    },
    [...TEMPLATE_NAMES, '@car', '@solar', '@e1', '@e2', '@e3', '@e4', '@e5', '@e6', '@e7', '@e8', '@e9', '@a1'],
  );

/* What a new one starts with where the agent adds it, to fill it itself: the rings and segments of the template, and
   no topic. */
export const newEmptyFile = (): ConfigDocument =>
  withShortGuids<ConfigDocument>({ ...rings(), topics: [], elements: [], alike: [] }, TEMPLATE_NAMES);
