/* Designer: GeoJSON data. The features of a collection are managed here: the Toolbox and the button under the table
   add them, and the Properties change and remove the one that is marked. */
import { h, type VNode } from 'preact';
import type { GeoDocument, GeoFeature, Geometry, Position } from './tools-document';
import { GeoData } from './tools-view.tsx';
import { capability, host } from '../../../common/tool/host';
import { boxOf, type Shown, toolBy, type Tool } from '../../../common/tool/kit';
/* what this tool needs of the page besides the core of the contract (src/client/common/tool/contract.ts) */
const needs = { map: capability('map') } as const;

/* Adds a feature to a collection, in the middle of what it has, and says what it is called as an element: a point, a
   line through it or an area around it. A collection that has nothing gets it where longitude and latitude are 0. */
function addFeature(doc: GeoDocument, what: 'point' | 'line' | 'area'): string {
  const box = boxOf(doc.features);
  const [x, y]: Position = box ? [(box.west + box.east) / 2, (box.south + box.north) / 2] : [0, 0];
  /* about a hundred metres, so that a line and an area can be seen where a street can */
  const far = 0.0015;
  const geometry: Geometry =
    what === 'point'
      ? { type: 'Point', coordinates: [x, y] }
      : what === 'line'
        ? {
            type: 'LineString',
            coordinates: [
              [x - far, y],
              [x + far, y],
            ],
          }
        : {
            type: 'Polygon',
            coordinates: [
              [
                [x - far, y - far],
                [x + far, y - far],
                [x + far, y + far],
                [x - far, y + far],
                [x - far, y - far],
              ],
            ],
          };
  const ids = doc.features.map(feature => feature.id);
  let number = doc.features.length + 1;
  while (ids.includes(`f${number}`)) number++;
  const feature: GeoFeature = { type: 'Feature', id: `f${number}`, geometry, properties: { name: `New ${what}` } };
  doc.features.push(feature);
  return `f.${feature.id}`;
}

export const view: Tool = toolBy(() =>
  host.documents.editor<GeoDocument>({
    View: (shown: Shown<GeoDocument>): VNode =>
      h(GeoData, {
        ...shown,
        colour: host.catalogue.kind(shown.item.kind).colour,
        add: () => {
          let made = '';
          void shown.change(
            doc => {
              made = addFeature(doc, 'point');
            },
            () => made,
          );
        },
      }) as VNode,
    empty: () => ({ type: 'FeatureCollection', features: [] }),
    onto: 'the data',
    offers: [
      {
        title: 'Features',
        entries: [
          { id: 'point', label: 'Point', icon: 'pin', colour: 'teal' },
          { id: 'line', label: 'Line', icon: 'flow', colour: 'teal' },
          { id: 'area', label: 'Area', icon: 'shapes', colour: 'teal' },
        ],
      },
    ],
    add: (doc, { entry }) => addFeature(doc, entry as 'point' | 'line' | 'area'),
    sheet: (doc, element, sheets) =>
      element.startsWith('f.') ? needs.map.featureSheet(doc, element.slice(2), sheets) : null,
  }),
);

/* the ways it shows, in the order of their buttons: the one it opens in is the last */
export const shows = ['text', 'map', 'table'] as const;
