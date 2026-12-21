/* What is wrong in GeoJSON data beside what keeps its tool from reading it: a place that is no place on the earth, a
   line or an area with too few places, an area that is not closed, and an id that more than one feature carries. */
import type { DocumentChecks } from '../../../../../../core/platform/service/statement';
import { isObject, said, twice } from '../../../../../../core/platform/service/checking';

const onEarth = (place: unknown): boolean =>
  Array.isArray(place) && Math.abs(Number(place[0])) <= 180 && Math.abs(Number(place[1])) <= 90;

export const checks: DocumentChecks = ({ document }) => {
  const found: string[] = [];
  const features: unknown[] = isObject(document) && Array.isArray(document.features) ? document.features : [];
  twice(features, 'features', 'id', found);
  features.forEach((feature, at) => {
    const geometry = isObject(feature) && isObject(feature.geometry) ? feature.geometry : undefined;
    if (!geometry || !Array.isArray(geometry.coordinates)) {
      return;
    }
    const path = `features[${at}].geometry.coordinates`;
    const places: Array<{ place: unknown; path: string }> = [];
    if (geometry.type === 'Point') {
      places.push({ place: geometry.coordinates, path });
    }
    if (geometry.type === 'LineString') {
      if (geometry.coordinates.length < 2) {
        found.push(`${path} holds fewer than two places: a line needs two`);
      }
      geometry.coordinates.forEach((place: unknown, one) => places.push({ place, path: `${path}[${one}]` }));
    }
    if (geometry.type === 'Polygon') {
      geometry.coordinates.forEach((ring: unknown, r) => {
        if (!Array.isArray(ring)) {
          return;
        }
        if (ring.length < 4) {
          found.push(`${path}[${r}] holds fewer than four places: a ring of an area needs three and its first again`);
        } else if (JSON.stringify(ring[0]) !== JSON.stringify(ring.at(-1))) {
          found.push(`${path}[${r}] is not closed: its last place is not its first`);
        }
        ring.forEach((place: unknown, one) => places.push({ place, path: `${path}[${r}][${one}]` }));
      });
    }
    for (const one of places) {
      if (!onEarth(one.place)) {
        found.push(`${one.path} is no place on the earth: longitude is -180 to 180, latitude -90 to 90`);
      }
    }
  });
  return said(found);
};
