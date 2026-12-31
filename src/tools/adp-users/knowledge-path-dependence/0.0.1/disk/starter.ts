/* What a new path dependency graph starts with: something everybody knows, how a paved road came to be beside a
   shortcut, which a person makes their own. */
import type { PathDocument } from '../document';
import { withShortGuids } from '../../../../../core/platform/ids';

/* the names below stand for ids: each document made from it gets a ShortGuid for each (src/core/platform/ids.ts) */
export const newExampleFile = (): PathDocument =>
  withShortGuids<PathDocument>(
    {
      steps: [
        { id: 'start', name: 'A meadow between two villages', x: 0, y: 120 },
        { id: 'track', name: 'A track round the hill', x: 230, y: 120, when: 'First' },
        { id: 'bridge', name: 'Over the stream', x: 230, y: 0, when: 'First' },
        { id: 'road', name: 'The track is paved', x: 460, y: 120, when: 'Later' },
        { id: 'tunnel', name: 'Straight through the hill', x: 690, y: 20 },
        { id: 'wider', name: 'The road is made wider', x: 690, y: 220 },
      ],
      ways: [
        { id: 'w1', from: 'start', to: 'track', happened: 'taken', pull: 55, distance: 10 },
        { id: 'w2', from: 'start', to: 'bridge', happened: 'shut', pull: 40, distance: 30 },
        { id: 'w3', from: 'track', to: 'road', happened: 'taken', pull: 60, distance: 10 },
        { id: 'w4', from: 'road', to: 'wider', happened: 'unknown', pull: 40, distance: 10 },
        { id: 'w5', from: 'road', to: 'tunnel', happened: 'unknown', pull: 65, distance: 80 },
      ],
      gravity: [
        { id: 'g1', name: 'Everybody walks here', step: 'track', strength: 35, x: 235, y: 230 },
        { id: 'g2', name: 'Houses stand along it', step: 'road', strength: 45, x: 465, y: 230 },
      ],
    },
    ['start', 'track', 'bridge', 'road', 'tunnel', 'wider', 'w1', 'w2', 'w3', 'w4', 'w5', 'g1', 'g2'],
  );

/* What a new one starts with where the agent adds it, to fill it itself: nothing. */
export const newEmptyFile = (): PathDocument => ({ steps: [], ways: [], gravity: [] });
