/* Diagram of a map view: its layers, the first of which is drawn over the others, and where the map opens. A layer
   shows the features of GeoJSON data, an item of the project named by its id, in a colour, with or without their
   names, and keeps them to what its filter says. */
import type { Position } from '../data-geojson/tools-document';

export interface MapLayer {
  name: string;
  /* the id of the item that holds the GeoJSON data */
  data?: string;
  colour: string;
  hidden?: boolean;
  /* whether the features show their names */
  labels?: boolean;
  /* what the features are kept to, as status = 'open' AND homes >= 50 */
  filter?: string;
}
export interface MapDocument {
  layers: MapLayer[];
  /* the middle of the map and how close it is when it opens; without them it opens on everything it shows */
  at?: Position;
  zoom?: number;
  /* whether what the layers keep shows as a map or as a table */
  shows?: 'map' | 'table';
  /* the base layer it is drawn over (data-geojson/client/tools-bases.ts); without it, the one the Settings say */
  base?: string;
}
