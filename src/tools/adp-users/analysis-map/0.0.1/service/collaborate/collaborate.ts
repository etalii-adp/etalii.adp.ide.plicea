/* How a map view is shared by a collaboration (spec 102): the map and its layers, each an object of its own
   (objects.ts), and its file, which is JSON, as what a guest's page reads. The GeoJSON data its layers show is
   shared with it, so that the guests see the features and can draw on them. Nothing here reads a disk, draws, or knows
   a network. */

import type { Sharing } from '../../../../../ide/ide-collaboration/0.0.1/public';
import { isMapDocument, MAP_LINES, mapData, mapDocOf, mapNeedsIds, mapSharedOf, type MapObject } from './objects';
import type { MapDocument } from '../../document';

export const form: Sharing = kit =>
  kit.jsonForm<MapDocument, MapObject>({
    kind: 'analysis-map',
    fileKind: 'adp/analysis-map@0.0.1',
    called: 'map view',
    lines: MAP_LINES,
    isDocument: isMapDocument,
    empty: () => ({ layers: [] }),
    sharedOf: (doc, before) => mapSharedOf(kit.ordersOf, doc, before),
    docOf: mapDocOf,
    rewrite: mapNeedsIds,
    wrong: 'A map view has layers.',
    companions: mapData,
  });
