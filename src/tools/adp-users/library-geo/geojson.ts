/* GeoJSON itself, the document of GeoJSON data and the layers of a map view (RFC 7946), a collection of features. A feature has an id,
   a geometry, which is a point, a line or an area, each place as longitude and latitude, and properties, of which name
   is what it is called. */
export type Position = [longitude: number, latitude: number];
export type Geometry =
  | { type: 'Point'; coordinates: Position }
  | { type: 'LineString'; coordinates: Position[] }
  | { type: 'Polygon'; coordinates: Position[][] };
export type GeoValue = string | number | boolean;
/* A picture a point is drawn as in the place of a dot, as a military symbol is (etalii.adp spec 117, FR-023,
   contracts/geo-source.md): an SVG text, its size in pixels, the same at every zoom, and where in it its place is. It is
   drawn as an image, so nothing in it runs. It is never part of GeoJSON data on disk. */
export interface FeatureMark {
  readonly svg: string;
  readonly width: number;
  readonly height: number;
  readonly anchor: { readonly x: number; readonly y: number };
  /* the box of what the mark is of itself in the picture, without what is written beside it (a military symbol's
     modifiers), which its name is centred across; the whole picture where it is not said */
  readonly body?: { readonly x: number; readonly y: number; readonly width: number; readonly height: number };
  /* what the mark stands for, as the name of a military symbol, said when it is pointed at */
  readonly said?: string;
}
export interface GeoFeature {
  type: 'Feature';
  id: string;
  geometry: Geometry;
  properties: Record<string, GeoValue>;
  mark?: FeatureMark;
  /* What a line or an area is drawn as in the place of its own outline, as a tactical graphic is (an arrow, a boundary
     with its echelon, a fortified line): lines and areas on the map, which are not clicked themselves; the feature's
     own places are drawn thin under them, and are what is clicked and reshaped. It is never part of GeoJSON data on
     disk. */
  figure?: readonly Exclude<Geometry, { type: 'Point' }>[];
}
export interface GeoDocument {
  type: 'FeatureCollection';
  features: GeoFeature[];
}
