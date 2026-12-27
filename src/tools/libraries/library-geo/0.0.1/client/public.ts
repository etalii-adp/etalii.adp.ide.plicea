/* What a page may use of geo (etalii.adp spec 110, FR-027): the map, the ways to draw on it and the sheet of a feature. */
export {
  type Feature,
  REFERRER,
  EARTH,
  WHEEL_STEP,
  WHEEL_PACE,
  FADE,
  byKey,
  type MapAt,
  type DrawnLayer,
  type MapEdit,
  type MapTogether,
  type MapPoint,
  maps,
  mapUnder,
  mapShown,
  CREDIT,
  MOST_ID,
  NEAR,
  nameStyle,
  swallowClick,
  type DrawnMapPlane,
} from './map';
export { useMapPlane } from './use-map-plane';
export { MapPlane } from './map.tsx';
export * from './ways';
export * from './feature';
export * from './label';
