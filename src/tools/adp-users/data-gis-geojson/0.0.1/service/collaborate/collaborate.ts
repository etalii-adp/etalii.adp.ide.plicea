/* How GeoJSON data is shared by a collaboration (spec 102): its features, each an object of its own (objects.ts),
   and its file, which is JSON, as what a guest's page reads. Nothing here reads a disk, draws, or knows a network. */

import type { Sharing } from '../../../../../ide/ide-collaboration/0.0.1/public';
import { GEO_LINES, geoDocOf, geoNeedIds, geoSharedOf, isGeoDocument, type GeoObject } from './objects';
import type { GeoDocument } from '../../document';

export const form: Sharing = kit =>
  kit.jsonForm<GeoDocument, GeoObject>({
    kind: 'data-gis-geojson',
    fileKind: 'adp/data-gis-geojson@0.0.1',
    called: 'GeoJSON data',
    lines: GEO_LINES,
    isDocument: isGeoDocument,
    empty: () => ({ type: 'FeatureCollection', features: [] }),
    sharedOf: doc => geoSharedOf(doc),
    docOf: geoDocOf,
    rewrite: geoNeedIds,
    wrong: 'GeoJSON data is a collection of features.',
  });
