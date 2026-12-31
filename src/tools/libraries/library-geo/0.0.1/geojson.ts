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
     modifiers), which its name is centered across; the whole picture where it is not said */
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
  figure?: readonly FigurePart[];
}
/* A part of what a line or an area is drawn as (GeoFeature.figure), as mil-sym-ts draws a tactical graphic: a line or an
   area of places on the map, in its own color, width, dashes and fill where it says them; a text, as a graphic's
   modifiers and its letters are written (the M of a minefield, ENY); and a picture, as the mines inside a minefield are
   drawn. A text and a picture are as large at every zoom, at a place with an offset in pixels and turned by an angle in
   degrees; a picture is an image, so nothing in it runs. */
export type FigurePart =
  | {
      readonly kind: 'shape';
      readonly geometry: Exclude<Geometry, { type: 'Point' }>;
      readonly stroke?: string | undefined;
      readonly fill?: string | undefined;
      readonly width?: number | undefined;
      readonly dash?: string | undefined;
      readonly opacity?: number | undefined;
    }
  | {
      readonly kind: 'text';
      readonly at: Position;
      readonly text: string;
      readonly colour?: string | undefined;
      readonly size?: number | undefined;
      /* where the text stands to its place: begins, is centered on or ends at it (middle where not said) */
      readonly align?: 'start' | 'middle' | 'end';
      /* the color of the outline that keeps it readable on any ground */
      readonly outline?: string | undefined;
      readonly dx?: number;
      readonly dy?: number;
      readonly angle?: number | undefined;
    }
  | {
      readonly kind: 'image';
      readonly at: Position;
      readonly href: string;
      readonly width: number;
      readonly height: number;
      readonly dx?: number;
      readonly dy?: number;
      readonly angle?: number | undefined;
    };
export interface GeoDocument {
  type: 'FeatureCollection';
  features: GeoFeature[];
}
