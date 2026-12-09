/* GeoJSON itself, the document of GeoJSON data and the layers of a map view (RFC 7946), a collection of features. A feature has an id,
   a geometry, which is a point, a line or an area, each place as longitude and latitude, and properties, of which name
   is what it is called. */
export type Position = [longitude: number, latitude: number];
export type Geometry =
  | { type: 'Point'; coordinates: Position }
  | { type: 'LineString'; coordinates: Position[] }
  | { type: 'Polygon'; coordinates: Position[][] };
export type GeoValue = string | number | boolean;
export interface GeoFeature {
  type: 'Feature';
  id: string;
  geometry: Geometry;
  properties: Record<string, GeoValue>;
}
export interface GeoDocument {
  type: 'FeatureCollection';
  features: GeoFeature[];
}
