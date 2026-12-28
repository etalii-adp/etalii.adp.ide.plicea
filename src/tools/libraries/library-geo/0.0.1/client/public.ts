/* What a page may use of geo (etalii.adp spec 110, FR-027): the map, the ways to draw on it and the sheet of a feature. */
export {
  CREDIT,
  type DrawnLayer,
  type DrawnMapPlane,
  EARTH,
  FADE,
  type Feature,
  MOST_ID,
  type MapAt,
  type MapEdit,
  type MapPoint,
  type MapTogether,
  NEAR,
  REFERRER,
  WHEEL_PACE,
  WHEEL_STEP,
  byKey,
  mapIsAt,
  mapIsGone,
  mapShown,
  mapUnder,
  nameStyle,
  swallowClick,
} from './map';
export { useMapPlane } from './use-map-plane';
export { MapPlane } from './map.tsx';
export * from './ways';
export * from './feature';
export * from './label';
