// From a place on earth to a place on the map: the regions are fitted into the size of the map.
import type { Position, Region } from './types';

export type Projection = (position: Position) => [x: number, y: number];

const MARGIN = 12;

export function projectionOf(regions: Region[], width: number, height: number): Projection {
  const points = regions.flatMap(region => region.outline);
  if (!points.length) return () => [width / 2, height / 2];

  const west = Math.min(...points.map(p => p.longitude)), east = Math.max(...points.map(p => p.longitude));
  const south = Math.min(...points.map(p => p.latitude)), north = Math.max(...points.map(p => p.latitude));
  // one scale for both directions, so the regions keep their shape
  const scale = Math.min((width - 2 * MARGIN) / (east - west || 1), (height - 2 * MARGIN) / (north - south || 1));
  const left = (width - (east - west) * scale) / 2, top = (height - (north - south) * scale) / 2;

  return ({ longitude, latitude }) => [left + (longitude - west) * scale, top + (north - latitude) * scale];
}
