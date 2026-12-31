/* Diagram of a map view: its layers, the first of which is drawn over the others, and where the map opens. A layer
   shows the features of GeoJSON data, an item of the project named by its id, in a colour, with or without their
   names, and keeps them to what its filter says. */
import type { Position } from '../../../libraries/library-geo/0.0.1/public';
import { newShortGuid } from '../../../../core/platform/ids';

export interface MapLayer {
  /* what the layer is known by while the map view is shared with others (spec 102); a layer without one gets one */
  id?: string;
  name: string;
  /* the id of the item that holds the GeoJSON data */
  data?: string | undefined;
  colour: string;
  hidden?: boolean | undefined;
  /* whether the features show their names */
  labels?: boolean | undefined;
  /* whether its areas are filled strongly and without an outline, so that areas side by side read as a heat map */
  filled?: boolean | undefined;
  /* what the features are kept to, as status = 'open' AND homes >= 50 */
  filter?: string | undefined;
}
export interface MapDocument {
  layers: MapLayer[];
  /* the middle of the map and how close it is when it opens; without them it opens on everything it shows */
  at?: Position;
  zoom?: number;
  /* whether what the layers keep shows as a map or as a table */
  shows?: 'map' | 'table';
  /* the base layer it is drawn over (data-gis-geojson/client/bases.ts); without it, the one the Settings say */
  base?: string;
}

/* the colours a layer can have; the layers of a map get them by turns */
export const LAYER_COLOURS = ['blue', 'green', 'orange', 'purple', 'teal', 'yellow', 'red', 'muted'];

/* what an id of a layer may be: letters, digits, - and _, short enough that the id of its object is one of the
   protocol (spec 102) */
export const LAYER_ID = /^[A-Za-z0-9_-]{1,62}$/;
/* a new id of a layer: a ShortGuid, as every id (src/core/platform/ids.ts) */
export const newLayerId = newShortGuid;
