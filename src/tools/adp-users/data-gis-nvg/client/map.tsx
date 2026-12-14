/* NATO Vector Graphics data on a map (etalii.adp spec 117, FR-023, FR-024, FR-027): every element as a feature of
   library-geo's map, a symbol drawn as its picture by library-mil-sym, once that is loaded (a plain marker until then,
   and where it cannot be drawn), on the base layer its entry says or else the Settings of maps. */
import type { VNode } from 'preact';
import { useEffect, useMemo, useState } from 'preact/hooks';
import { LevelHead, Side, Search, wayOfKey } from '../../../../core/client/common/tool/kit';
import { DRAW_WAYS, MapPlane, type MapAt, type MapEdit, type MapTogether } from '../../library-geo/client/public';
import type { BaseLayer, FeatureMark, GeoFeature } from '../../library-geo/public';
import { symbolPicture } from '../../library-mil-sym/client/public';
import type { NvgDocument, NvgElement } from '../format/read';
import { allOf } from '../format/read';
import { featuresOf } from './geo';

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

/* draws the pictures of the symbols of these elements that are not drawn yet, and says when some came */
async function drawSymbols(elements: readonly NvgElement[]): Promise<boolean> {
  let came = false;
  for (const element of elements) {
    const key = markKey(element);
    if (!key || pictures.has(key) || !element.symbol) continue;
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

/* the features of the elements, a point with a symbol carrying its picture where it was drawn */
function markedFeatures(document: NvgDocument): GeoFeature[] {
  const byKey = new Map(allOf(document.elements).map(element => [element.key, element]));
  return featuresOf(document.elements).map(feature => {
    if (feature.geometry.type !== 'Point') return feature;
    const element = byKey.get(feature.id.replace(/#\d+$/, ''));
    const key = element && markKey(element);
    const mark = key ? pictures.get(key) : undefined;
    return mark ? { ...feature, mark } : feature;
  });
}
const says = (feature: GeoFeature, looked: string): boolean =>
  !looked ||
  Object.values(feature.properties).some(value => String(value).toLowerCase().includes(looked)) ||
  feature.id.toLowerCase().includes(looked);

export const NvgMap = ({
  document,
  colour,
  base,
  picked,
  pick,
  menu,
  up,
  edit,
  choose,
  together,
}: {
  document: NvgDocument;
  colour: string;
  base: BaseLayer;
  picked: string;
  pick: (element: string) => void;
  /* opens the context menu of the element marked, at a point of the page */
  menu: (x: number, y: number) => void;
  up: (() => void) | undefined;
  /* what the Toolbox's ways draw, reshape and erase on the map; none where the data cannot be changed */
  edit?: MapEdit;
  /* chooses a way of the Toolbox by its key (V, P, L, A, E) */
  choose?: (way: string) => void;
  /* the others the data is shared with (spec 102) */
  together?: MapTogether;
}): VNode => {
  const [where, move] = useState<MapAt | null>(null);
  const [search, find] = useState('');
  const [drawn, redraw] = useState(0);
  useEffect(() => {
    let gone = false;
    void drawSymbols(allOf(document.elements)).then(came => {
      if (came && !gone) redraw(count => count + 1);
    });
    return () => {
      gone = true;
    };
  }, [document]);
  const features = useMemo(() => markedFeatures(document), [document, drawn]);
  const looked = search.trim().toLowerCase();
  return (
    <div class="tool nvg">
      <Side>
        <Search value={search} find={find} label="Search these elements" />
      </Side>
      <div
        class="tbody"
        onKeyDown={event => {
          if ((event.target as Element).closest('input,textarea,select')) return;
          const to = edit ? wayOfKey(event, DRAW_WAYS) : undefined;
          if (to) {
            event.preventDefault();
            choose?.(to);
          }
        }}
      >
        <MapPlane
          layers={[
            {
              key: 'n',
              colour,
              labels: true,
              features,
              faded: looked ? new Set(features.filter(one => !says(one, looked)).map(one => one.id)) : undefined,
              /* an element is linked by its uri (service/items), shown on the first point of several */
              item: feature =>
                /#(?!1$)\d+$/.test(feature.id) ? undefined : (feature.properties.uri as string | undefined),
            },
          ]}
          where={where}
          move={move}
          picked={picked}
          pick={pick}
          base={base}
          menu={menu}
          together={together}
          several
          edit={edit}
        >
          <LevelHead up={up} />
        </MapPlane>
      </div>
    </div>
  );
};
