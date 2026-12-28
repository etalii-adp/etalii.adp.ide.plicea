/* NATO Vector Graphics data as a source of the layers of map views (etalii.adp spec 117, FR-049 to FR-054,
   contracts/geo-source.md): its elements as features, drawn as the designer draws them, a symbol as its picture once
   library-mil-sym drew it; what a filter reads of an element (type, uri, label, symbol, symbolName, its modifiers by
   name, style);
   and a drawing, a move, a reshape and a removal made as splices of the text (format/edit.ts). It is offered when the
   tool's code is loaded (client.ts), so that a map view takes NVG layers without being made of this tool. */
import {
  sourcesChanged,
  type FeatureMark,
  type FigurePart,
  type GeoFeature,
  type GeoSource,
  type Position,
} from '../../../../../libraries/library-geo/0.0.1/public';
import {
  graphicFigure,
  graphicShape,
  scaleAt,
  symbolInfo,
  symbolPicture,
  type GraphicShape,
} from '../../../../../libraries/library-mil-sym/0.0.1/client/public';
import { readable, withAdded, withRemoved } from '../../format/edit';
import { allOf, readNvg, type NvgDocument } from '../../format/read-nvg';
import type { NvgElement } from '../../format/read';
import { newExampleFile } from '../../disk/starter';
import { kind } from '../../tool';
import { featuresOf } from './geo';
import { DEFAULT_SYMBOL_SIZE } from '../tool-settings';
import { drawnXml, reshaped } from '../operations';
import { ELEMENT, keyOf } from '../shared';
import { nonEmpty } from '../../../../../../core/platform/present';

/* the size of a symbol's icon on the map, in pixels */
/* how large a symbol of one place is drawn, in pixels, as the settings of the tool say (tool-settings.ts); a map
   tells it before it draws (sizeSymbols) */
let symbolSize = DEFAULT_SYMBOL_SIZE;
/** Draws the symbols of one place this large from now on, in pixels. */
export const sizeSymbols = (size: number): void => {
  symbolSize = size;
};
/* whether a symbol is drawn with the texts of its modifiers (its unique designation, its higher formation and the
   like), as the button beside the search of the map says (Peter, 2026-12-18); without them it keeps its course, which
   is no text */
let symbolLabels = true;
/** Draws the symbols of one place with or without the texts of their modifiers from now on. */
export const labelSymbols = (on: boolean): void => {
  symbolLabels = on;
};
const UNLABELLED = new Set(['Q']);
const drawnModifiers = (modifiers: Readonly<Record<string, string>>): Readonly<Record<string, string>> =>
  symbolLabels ? modifiers : Object.fromEntries(Object.entries(modifiers).filter(([name]) => UNLABELLED.has(name)));
/* the pictures of symbols drawn so far, by their code and modifiers; nothing for one that cannot be drawn */
const pictures = new Map<string, FeatureMark | null>();
const markKey = (element: NvgElement): string | undefined =>
  element.symbol
    ? `${symbolSize}|${element.symbol.scheme}:${element.symbol.code}|${Object.entries(drawnModifiers(element.modifiers))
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
  return nonEmpty(key && names.get(key));
};

/* the figures of the tactical graphics drawn so far (a line or an area with a symbol mil-sym-ts draws as lines, areas,
   texts and pictures of its own), by their code, modifiers and places, and then by the zoom of the map they were drawn
   for; nothing for one that is no such graphic */
const figures = new Map<string, Map<number, readonly FigurePart[] | null>>();
/* the shapes NVG gives by a centre and measures, which a graphic drawn by measures (a circle, a rectangle, a sector) is
   kept as */
const AROUND: readonly string[] = ['circle', 'ellipse', 'rect', 'arcband'];
/** The modifiers an element of a type says by its measures (AM, distances, AN, azimuths), which its Properties do not
    show among its modifiers. */
export const MEASURED_MODIFIERS: Readonly<Record<string, readonly string[]>> = {
  circle: ['AM'],
  ellipse: ['AM', 'AN'],
  rect: ['AM', 'AN'],
  arcband: ['AM', 'AN'],
  corridor: ['AM'],
};
const figureKey = (element: NvgElement): string | undefined => {
  const mark = markKey(element);
  return mark && (element.places.length > 1 || AROUND.includes(element.type))
    ? `${mark}|${element.type}|${element.places.map(place => place.join(',')).join(' ')}|${Object.entries(
        element.measures,
      )
        .map(([name, value]) => `${name}=${value}`)
        .join(';')}`
    : undefined;
};
/* metres between two places, along the sphere */
function metresBetween([x1, y1]: readonly [number, number], [x2, y2]: readonly [number, number]): number {
  const rad = Math.PI / 180;
  const a =
    Math.sin(((y2 - y1) * rad) / 2) ** 2 +
    Math.cos(y1 * rad) * Math.cos(y2 * rad) * Math.sin(((x2 - x1) * rad) / 2) ** 2;
  return 2 * 6_371_008.8 * Math.asin(Math.min(1, Math.sqrt(a)));
}
const round = (value: number): string => String(Math.round(value * 10) / 10);
/** What mil-sym-ts draws a graphic of an element with: its places, and its modifiers with the measures it is drawn by
    (AM, distances in metres, AN, azimuths in degrees) taken from the shape NVG keeps it as, where its modifiers do not
    say them: the radius of a circle, the length and width of a rectangle, the ranges and azimuths of an arc band, the
    width of a corridor, and of a line of two places that is a rectangle along them (shape box) a third of its length as
   its width. */
export function figureInputs(
  element: NvgElement,
  shape?: GraphicShape,
): {
  places: Position[];
  modifiers: Readonly<Record<string, string>>;
} {
  const places = element.places.map(([x, y]): Position => [x, y]);
  const { measures, modifiers } = element;
  /* the measures of the shape win over AM and AN among the modifiers, which the Properties do not show for it; a line of
     two places takes AM only where its modifiers do not say it */
  const said = (am?: string, an?: string): Readonly<Record<string, string>> => ({
    ...modifiers,
    ...(am !== undefined ? { AM: am } : {}),
    ...(an !== undefined ? { AN: an } : {}),
  });
  switch (element.type) {
    case 'circle':
      return { places: places.slice(0, 1), modifiers: said(measures.r !== undefined ? round(measures.r) : undefined) };
    case 'ellipse':
    case 'rect':
      return {
        places: places.slice(0, 1),
        modifiers: said(
          measures.rx !== undefined && measures.ry !== undefined
            ? `${round(2 * measures.rx)},${round(2 * measures.ry)}`
            : undefined,
          round(measures.rotation ?? 0),
        ),
      };
    case 'arcband':
      return {
        places: places.slice(0, 1),
        modifiers: said(
          measures.maxr !== undefined ? `${round(measures.minr ?? 0)},${round(measures.maxr)}` : undefined,
          `${round(measures.startangle ?? 0)},${round(measures.endangle ?? 360)}`,
        ),
      };
    case 'corridor':
      return { places, modifiers: said(measures.width !== undefined ? round(measures.width) : undefined) };
    default:
      return {
        places,
        modifiers:
          shape === 'box' && places.length === 2 && places[0] && places[1]
            ? { AM: round(metresBetween(places[0], places[1]) / 3), ...modifiers }
            : modifiers,
      };
  }
}
/* the step of zoom a graphic is drawn for: the whole zoom of the map's tiles, or -1 where no map says its zoom */
const stepOf = (zoom: number | undefined): number => (zoom === undefined ? -1 : Math.max(0, Math.round(zoom)));
/* the scale a graphic is drawn at: the scale of the map at its zoom and the graphic's latitude, so that its arrowheads,
   teeth, texts and pictures are as large as mil-sym-ts means them on the map shown; where no map says its zoom, as if
   what it spans were some 600 pixels wide */
function scaleOf(element: NvgElement, step: number): number {
  const ys = element.places.map(place => place[1]);
  if (step >= 0) {
    return scaleAt(step, (Math.min(...ys) + Math.max(...ys)) / 2);
  }
  const xs = element.places.map(place => place[0]);
  const metres = Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)) * 111_000;
  return Math.max(1000, Math.round(metres * 6.3));
}
/* the figure of a graphic for a zoom: the one drawn for it, or while that is on its way the one drawn for the zoom
   nearest to it */
function figureFor(element: NvgElement, step: number): readonly FigurePart[] | undefined {
  const key = figureKey(element);
  const drawn = key ? figures.get(key) : undefined;
  if (!drawn) {
    return undefined;
  }
  if (drawn.has(step)) {
    return drawn.get(step) ?? undefined;
  }
  let nearest: readonly FigurePart[] | undefined;
  let by = Infinity;
  for (const [zoom, figure] of drawn) {
    if (figure && Math.abs(zoom - step) < by) {
      [nearest, by] = [figure, Math.abs(zoom - step)];
    }
  }
  return nearest;
}

/* draws the pictures of the symbols of these elements that are not drawn yet, and learns what each stands for, and
   says when some came; the tactical graphics are drawn for the zoom of the map they are shown on */
export async function drawSymbols(elements: readonly NvgElement[], zoom?: number): Promise<boolean> {
  let came = false;
  const step = stepOf(zoom);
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
    if (shaped && element.symbol) {
      const drawn = figures.get(shaped) ?? new Map<number, readonly FigurePart[] | null>();
      figures.set(shaped, drawn);
      if (drawn.has(step)) {
        continue;
      }
      try {
        const inputs = figureInputs(element, await graphicShape(element.symbol.scheme, element.symbol.code));
        const parts = await graphicFigure(
          element.symbol.scheme,
          element.symbol.code,
          inputs.places,
          inputs.modifiers,
          scaleOf(element, step),
        );
        drawn.set(step, parts.length ? parts : null);
      } catch {
        drawn.set(step, null);
      }
      if (drawn.size > 12) {
        drawn.delete(drawn.keys().next().value as number);
      }
      came = true;
      continue;
    }
    const key = markKey(element);
    if (!key || pictures.has(key) || !element.symbol || element.places.length > 1) {
      continue;
    }
    try {
      const picture = await symbolPicture(
        element.symbol.scheme,
        element.symbol.code,
        drawnModifiers(element.modifiers),
        symbolSize,
      );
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
export function markedFeatures(document: NvgDocument, zoom?: number): GeoFeature[] {
  const step = stepOf(zoom);
  const byKey = new Map(allOf(document.elements).map(element => [element.key, element]));
  return featuresOf(document.elements).map(feature => {
    const element = byKey.get(feature.id.replace(/#\d+$/, ''));
    const symbolName = element && symbolNameOf(element);
    const named = symbolName ? { ...feature, properties: { ...feature.properties, symbolName } } : feature;
    if (feature.geometry.type !== 'Point') {
      const figure = element && figureFor(element, step);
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
    if (read.size > 32) {
      read.clear();
    }
    read.set(text, document);
  }
  return document;
}

export const nvgSource: GeoSource = {
  kind: kind.name,
  text: true,
  empty: () => newExampleFile(),
  features: (doc, view) => {
    if (typeof doc !== 'string') {
      return [];
    }
    const document = documentOf(doc);
    if (document.fault) {
      return [];
    }
    /* the pictures of its symbols are drawn once, and the maps that show them are told when they came */
    void drawSymbols(allOf(document.elements), view?.zoom).then(came => {
      if (came) {
        sourcesChanged();
      }
    });
    return markedFeatures(document, view?.zoom);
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
