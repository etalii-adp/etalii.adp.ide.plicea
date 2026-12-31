/* What is wrong in a map's .gmap beside what keeps its tool from reading it: a layer colour that is none of the
   palette, an id that is no layer id or that two layers carry, a place or a zoom the map cannot show, and a filter
   that is not one of the language of filters, read as the map reads it, by its Lark grammar (format/filter.ts). */
import type { DocumentChecks } from '../../../../../../core/platform/service/statement';
import {
  checked,
  flag,
  isObject,
  listOf,
  number,
  objectOf,
  oneOf,
  text,
  textLike,
  twice,
} from '../../../../../../core/platform/service/checking';
import { LAYER_COLOURS, LAYER_ID } from '../../document';
import { ZOOM } from '../../../../../libraries/library-geo/0.0.1/public';
import { loaded, parse } from '../../format/filter';

const layer = objectOf(
  {
    id: textLike('a layer id: 1 to 62 letters, digits, _ or -', LAYER_ID),
    name: text,
    data: text,
    colour: oneOf(...LAYER_COLOURS),
    hidden: flag,
    labels: flag,
    filled: flag,
    filter: text,
  },
  ['name', 'colour'],
);
const form = objectOf({ layers: listOf(layer), zoom: number, shows: oneOf('map', 'table'), base: text }, ['layers']);

export const checks: DocumentChecks = async ({ document }) => {
  const layers = isObject(document) && Array.isArray(document.layers) ? document.layers : [];
  const filters = layers.flatMap((one: unknown, at) =>
    isObject(one) && typeof one.filter === 'string' && one.filter.trim() ? [{ at, text: one.filter }] : [],
  );
  if (filters.length) {
    await loaded();
  }
  return checked(document, form, (doc, found) => {
    twice(doc.layers, 'layers', 'id', found);
    const at = doc.at;
    if (at !== undefined && !(Array.isArray(at) && Math.abs(Number(at[0])) <= 180 && Math.abs(Number(at[1])) <= 90)) {
      found.push('at is no place on the earth: a longitude from -180 to 180 and a latitude from -90 to 90');
    }
    if (typeof doc.zoom === 'number' && (doc.zoom < ZOOM.least || doc.zoom > ZOOM.most)) {
      found.push(`zoom is not from ${ZOOM.least} to ${ZOOM.most}, as close as the map shows`);
    }
    for (const one of filters) {
      try {
        parse(one.text);
      } catch (error) {
        found.push(`layers[${one.at}].filter is no filter: ${error instanceof Error ? error.message : String(error)}`);
      }
    }
  });
};
