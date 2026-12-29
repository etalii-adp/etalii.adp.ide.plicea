/* What a new tension graph starts with: a small question everybody knows, how warm an office is, which a person makes
   their own. There is no setting that suits all three. */
import type { TensionDocument } from '../document';
import { withShortGuids } from '../../../../../core/platform/ids';

/* the names below stand for ids: each document made from it gets a ShortGuid for each (src/core/platform/ids.ts) */
export const newExampleFile = (): TensionDocument =>
  withShortGuids<TensionDocument>(
    {
      values: [
        { id: 'heating', name: 'Heating', low: 'off', high: 'full', at: 50 },
        { id: 'windows', name: 'Open windows', low: 'closed', high: 'all day', at: 40 },
        { id: 'cost', name: 'Energy bill', low: 'low', high: 'high', at: 50 },
      ],
      parties: [
        { id: 'window', name: 'Desk by the window' },
        { id: 'radiator', name: 'Desk by the radiator' },
        { id: 'budget', name: 'Budget', need: true },
      ],
      wishes: [
        {
          id: 'w1',
          party: 'window',
          value: 'heating',
          wants: 80,
          room: 10,
          strength: 3,
          because: 'It is cold there.',
        },
        { id: 'w2', party: 'radiator', value: 'heating', wants: 35, room: 15, strength: 2 },
        { id: 'w3', party: 'radiator', value: 'windows', wants: 70, room: 20, strength: 3 },
        { id: 'w4', party: 'window', value: 'windows', wants: 15, room: 15, strength: 2 },
        { id: 'w5', party: 'budget', value: 'cost', wants: 30, room: 15, strength: 3 },
      ],
      influences: [
        { id: 'i1', from: 'heating', to: 'cost', effect: 70, certainty: 'known' },
        { id: 'i2', from: 'windows', to: 'cost', effect: 30, certainty: 'likely' },
      ],
      attempts: [],
    },
    ['heating', 'windows', 'cost', 'window', 'radiator', 'budget', 'w1', 'w2', 'w3', 'w4', 'w5', 'i1', 'i2'],
  );

/* What a new one starts with where the agent adds it, to fill it itself: nothing. */
export const newEmptyFile = (): TensionDocument => ({
  values: [],
  parties: [],
  wishes: [],
  influences: [],
  attempts: [],
});
