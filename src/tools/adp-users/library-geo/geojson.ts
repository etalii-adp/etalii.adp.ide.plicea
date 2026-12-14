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
  /* what the mark stands for, as the name of a military symbol, said when it is pointed at */
  readonly said?: string;
}
export interface GeoFeature {
  type: 'Feature';
  id: string;
  geometry: Geometry;
  properties: Record<string, GeoValue>;
  mark?: FeatureMark;
}
export interface GeoDocument {
  type: 'FeatureCollection';
  features: GeoFeature[];
}
