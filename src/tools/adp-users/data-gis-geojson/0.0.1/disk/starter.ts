/* What new GeoJSON data starts with: a point, a line and an area that show what the tool is for, which a person makes
   their own. */
import type { GeoDocument } from '../document';
import { withShortGuids } from '../../../../../core/platform/ids';

/* the names below stand for ids: each document made from it gets a ShortGuid for each (src/core/platform/ids.ts) */
export const newExampleFile = (): GeoDocument =>
  withShortGuids<GeoDocument>(
    {
      type: 'FeatureCollection',
      features: [
        {
          type: 'Feature',
          id: 'f1',
          geometry: { type: 'Point', coordinates: [-0.0015, 51.4779] },
          properties: { name: 'A place', kind: 'point' },
        },
        {
          type: 'Feature',
          id: 'f2',
          geometry: {
            type: 'LineString',
            coordinates: [
              [-0.0085, 51.4812],
              [-0.0015, 51.4779],
              [0.0052, 51.4768],
            ],
          },
          properties: { name: 'A way', kind: 'line' },
        },
        {
          type: 'Feature',
          id: 'f3',
          geometry: {
            type: 'Polygon',
            coordinates: [
              [
                [-0.0072, 51.4748],
                [0.0041, 51.4748],
                [0.0041, 51.4802],
                [-0.0072, 51.4802],
                [-0.0072, 51.4748],
              ],
            ],
          },
          properties: { name: 'An area', kind: 'area' },
        },
      ],
    },
    ['f1', 'f2', 'f3'],
  );

/* What a new one starts with where the agent adds it, to fill it itself: no feature. */
export const newEmptyFile = (): GeoDocument => ({ type: 'FeatureCollection', features: [] });
