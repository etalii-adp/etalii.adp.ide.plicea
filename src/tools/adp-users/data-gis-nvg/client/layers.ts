/* NATO Vector Graphics data as a source of the layers of map views (etalii.adp spec 117, FR-049 to FR-054,
   contracts/geo-source.md): its elements as features, drawn as the designer draws them, a symbol as its picture once
   library-mil-sym drew it; what a filter reads of an element (type, uri, label, symbol, symbolName, its modifiers by
   name, style);
   and a drawing, a move, a reshape and a removal made as splices of the text (format/edit.ts). It is offered when the
   tool's code is loaded (client.ts), so that a map view takes NVG layers without being made of this tool. */
import {
  sourcesChanged,
  type FeatureMark,
  type GeoFeature,
  type GeoSource,
  type Position,
} from '../../library-geo/public';

type Figure = NonNullable<GeoFeature['figure']>;
import { graphicGeometry, symbolInfo, symbolPicture } from '../../library-mil-sym/client/public';
import { readable, withAdded, withRemoved } from '../format/edit';
import { allOf, readNvg, type NvgDocument, type NvgElement } from '../format/read';
import { starter } from '../disk/starter';
import { kind } from '../tool';
import { featuresOf } from './geo';
import { drawnXml, reshaped } from './operations';
import { ELEMENT, keyOf } from './shared';

/* the size of a symbol's icon on the map, in pixels */
const SYMBOL_SIZE = 36;
/* the pictures of symbols drawn so far, by their code and modifiers; nothing for one that cannot be drawn */
const pictures = new Map<string, FeatureMark | null>();
const markKey = (element: NvgElement): string | undefined =>
  element.symbol
    ? `${element.symbol.scheme}:${element.symbol.code}|${Object.entries(element.modifiers)
        .map(([name, value]) => `${name}=${value}`)
        .join(';')}`
    : undefined;

/* what each symbol stands for, by its scheme and code, as mil-sym names it; nothing for one it does not know */
const names = new Map<string, string | null>();
const symbolKey = (element: NvgElement): string | undefined =>
  element.symbol ? `${element.symbol.scheme}:${element.symbol.code}` : undefined;
/** What the symbol of an element stands for, where its name came already (drawSymbols): "Infantry", say. */
export const symbolNameOf = (element: NvgElement): string | undefined => {
  const key = symbolKey(element);
  return (key && names.get(key)) || undefined;
};

/* the figures of the tactical graphics drawn so far (a line or an area with a symbol mil-sym-ts draws as lines and areas
   of its own), by their code, modifiers and places; nothing for one that is no such graphic */
const figures = new Map<string, Figure | null>();
const figureKey = (element: NvgElement): string | undefined => {
  const mark = markKey(element);
  return mark && element.places.length > 1
    ? `${mark}|${element.places.map(place => place.join(',')).join(' ')}`
    : undefined;
};
/* the scale a graphic is drawn at: as if what it spans were some 300 pixels wide on the map, so that its arrowheads and
   teeth are in proportion to it */
function scaleOf(element: NvgElement): number {
  const xs = element.places.map(place => place[0]);
  const ys = element.places.map(place => place[1]);
  const metres = Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)) * 111_000;
  return Math.max(1000, Math.round(metres * 12.6));
}

/* draws the pictures of the symbols of these elements that are not drawn yet, and learns what each stands for, and
   says when some came */
export async function drawSymbols(elements: readonly NvgElement[]): Promise<boolean> {
  let came = false;
  for (const element of elements) {
    const named = symbolKey(element);
    if (named && element.symbol && !names.has(named)) {
      try {
        names.set(named, (await symbolInfo(element.symbol.scheme, element.symbol.code)).name || null);
      } catch {
        names.set(named, null);
      }
      came = true;
    }
    const shaped = figureKey(element);
    if (shaped && element.symbol && !figures.has(shaped)) {
      try {
        const drawn = await graphicGeometry(
          element.symbol.scheme,
          element.symbol.code,
          element.places.map(([x, y]): Position => [x, y]),
          element.modifiers,
          scaleOf(element),
        );
        const parts = drawn.flatMap(feature =>
          feature.geometry.type === 'Point' ? [] : [feature.geometry as Figure[number]],
        );
        figures.set(shaped, parts.length ? parts : null);
      } catch {
        figures.set(shaped, null);
      }
      came = true;
      continue;
    }
    const key = markKey(element);
    if (!key || pictures.has(key) || !element.symbol || element.places.length > 1) continue;
    try {
      const picture = await symbolPicture(element.symbol.scheme, element.symbol.code, element.modifiers, SYMBOL_SIZE);
      pictures.set(key, picture ?? null);
    } catch {
      pictures.set(key, null);
    }
    came = true;
  }
  return came;
}

/* the features of the elements, each with what its symbol stands for as symbolName, which a filter reads, and a point
   with a symbol carrying its picture where it was drawn, which says that name when it is pointed at */
export function markedFeatures(document: NvgDocument): GeoFeature[] {
  const byKey = new Map(allOf(document.elements).map(element => [element.key, element]));
  return featuresOf(document.elements).map(feature => {
    const element = byKey.get(feature.id.replace(/#\d+$/, ''));
    const symbolName = element && symbolNameOf(element);
    const named = symbolName ? { ...feature, properties: { ...feature.properties, symbolName } } : feature;
    if (feature.geometry.type !== 'Point') {
      const shaped = element && figureKey(element);
      const figure = shaped ? figures.get(shaped) : undefined;
      return figure ? { ...named, figure } : named;
    }
    const key = element && markKey(element);
    const mark = key ? pictures.get(key) : undefined;
    return mark ? { ...named, mark: symbolName ? { ...mark, said: symbolName } : mark } : named;
  });
}
/* the documents read last, by their text, so that a map drawn again reads each once */
const read = new Map<string, NvgDocument>();
function documentOf(text: string): NvgDocument {
  let document = read.get(text);
  if (!document) {
    document = readNvg(text);
    if (read.size > 32) read.clear();
    read.set(text, document);
  }
  return document;
}

export const nvgSource: GeoSource = {
  kind: kind.name,
  text: true,
  empty: () => starter(),
  features: doc => {
    if (typeof doc !== 'string') return [];
    const document = documentOf(doc);
    if (document.fault) return [];
    /* the pictures of its symbols are drawn once, and the maps that show them are told when they came */
    void drawSymbols(allOf(document.elements)).then(came => came && sourcesChanged());
    return markedFeatures(document);
  },
  apply: (doc, edit) => {
    const box = doc as { text: string };
    if ('add' in edit) {
      const xml = drawnXml(edit.add);
      box.text = withAdded(box.text, xml);
      const uri = /\suri="([^"]*)"/.exec(xml)?.[1] ?? '';
      return uri;
    }
    if ('reshape' in edit) {
      readable(box.text);
      box.text = reshaped(box.text, `${ELEMENT}${edit.reshape}`, edit.geometry);
      return '';
    }
    box.text = withRemoved(box.text, [...new Set(edit.delete.map(id => keyOf(`${ELEMENT}${id}`)))]);
    return '';
  },
};
