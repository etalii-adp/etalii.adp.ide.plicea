/* How GeoJSON data is shared by a collaboration (spec 102): its features, each an object of its own (tools-objects.ts),
   and its file, which is JSON, as what a guest's page reads. Nothing here reads a disk, draws, or knows a network. */
import { jsonForm } from '../../../../../storage/collaborate/json-form';
import { GEO_LINES, geoDocOf, geoNeedIds, geoSharedOf, isGeoDocument, type GeoObject } from './tools-objects';
import type { GeoDocument } from '../../tools-document';

export const form = jsonForm<GeoDocument, GeoObject>({
  kind: 'geodata',
  fileKind: 'adp/data-geojson@0.0.1',
  called: 'GeoJSON data',
  lines: GEO_LINES,
  isDocument: isGeoDocument,
  empty: () => ({ type: 'FeatureCollection', features: [] }),
  sharedOf: doc => geoSharedOf(doc),
  docOf: geoDocOf,
  rewrite: geoNeedIds,
  wrong: 'GeoJSON data is a collection of features.',
});
