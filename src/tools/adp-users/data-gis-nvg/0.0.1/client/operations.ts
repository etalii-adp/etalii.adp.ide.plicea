/* What the map, the table, the Toolbox and the Properties change of NATO Vector Graphics data (etalii.adp spec 117,
   FR-028), each as a text made of the text before (format/edit.ts): an element drawn on the map, one reshaped or moved
   there, and one added from the Toolbox. A change the text cannot take, as while it is not well-formed XML, is said in
   the Problems, and nothing is written. */
import type { Item, Shown, ToolHost } from '../../../../../core/client/portal/tool/kit';
import type { Geometry, Position } from '../../../../libraries/library-geo/0.0.1/public';
import {
  pointXml,
  readable,
  shapeXml,
  uriIn,
  withAdded,
  withMoved,
  withPlaceAt,
  withPlaces,
  type Said,
} from '../format/edit';
import { allOf } from '../format/read-nvg';
import { ELEMENT, keyOf, type NvgBox } from './shared';
import { featuresOf } from './map/geo';

/* the text made of the text before, or the text before where it cannot be made, with why in the Problems */
export function remade(host: ToolHost, item: Item, doc: NvgBox, make: (text: string) => string): boolean {
  try {
    doc.text = make(doc.text);
    return true;
  } catch (error) {
    host.problems.failed(item, (error as Error).message);
    return false;
  }
}
/* changes the text, and marks what pick answers once it is made */
export const rewrite = (
  host: ToolHost,
  item: Item,
  change: Shown<NvgBox>['change'],
  make: (text: string) => string,
  pick?: string | (() => string),
): Promise<void> => change(doc => void remade(host, item, doc, make), pick);

/* the XML of an element drawn on the map: a point, a line, or an area without its closing place */
export function drawnXml(geometry: Geometry, said: Said = {}): string {
  if (geometry.type === 'Point') {
    return pointXml(geometry.coordinates, said);
  }
  if (geometry.type === 'LineString') {
    return shapeXml('polyline', geometry.coordinates, said);
  }
  const ring = geometry.coordinates[0] ?? [];
  const [first] = ring;
  const last = ring.at(-1);
  const open =
    first && last && ring.length > 3 && first[0] === last[0] && first[1] === last[1] ? ring.slice(0, -1) : ring;
  return shapeXml('polygon', open, said);
}
/* adds an element drawn on the map or from the Toolbox; what it is called on the map, or '' where it was not added */
export function added(host: ToolHost, item: Item, doc: NvgBox, xml: string): string {
  const uri = uriIn(xml);
  return uri && remade(host, item, doc, text => withAdded(text, xml)) ? `${ELEMENT}${uri}` : '';
}

export const placesOf = (geometry: Geometry): readonly Position[] =>
  geometry.type === 'Point'
    ? [geometry.coordinates]
    : geometry.type === 'LineString'
      ? geometry.coordinates
      : (geometry.coordinates[0] ?? []);
/* the text with an element of the map given the shape it was moved or reshaped to: a point, a line and an area take the
   places, one point of several its own, and a shape NVG gives by a center and measures is moved as far as it was */
export function reshaped(text: string, element: string, geometry: Geometry): string {
  const key = keyOf(element);
  const part = /#(\d+)$/.exec(element);
  const to = placesOf(geometry);
  if (part && to[0]) {
    return withPlaceAt(text, key, Number(part[1]), to[0]);
  }
  const found = allOf(readable(text).elements).find(one => one.key === key);
  if (!found) {
    return text;
  }
  if (['point', 'text', 'polyline', 'polygon'].includes(found.type)) {
    return withPlaces(text, key, to);
  }
  const was = featuresOf([found])[0];
  const from = was && placesOf(was.geometry)[0];
  return from && to[0] ? withMoved(text, key, to[0][0] - from[0], to[0][1] - from[1]) : text;
}
