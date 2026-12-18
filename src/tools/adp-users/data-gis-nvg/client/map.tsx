/* NATO Vector Graphics data on a map (etalii.adp spec 117, FR-023, FR-024, FR-027): every element as a feature of
   library-geo's map, a symbol drawn as its picture by library-mil-sym, once that is loaded (a plain marker until then,
   and where it cannot be drawn), on the base layer its entry says or else the Settings of maps. */
import type { VNode } from 'preact';
import { useEffect, useMemo, useState } from 'preact/hooks';
import { LevelHead, Side, Search, wayOfKey } from '../../../../core/client/common/tool/kit';
import { ico } from '../../../ide/ide-symbols/client/public';
import { DRAW_WAYS, MapPlane, type MapAt, type MapEdit, type MapTogether } from '../../library-geo/client/public';
import type { BaseLayer, GeoFeature } from '../../library-geo/public';
import type { NvgDocument } from '../format/read';
import { allOf } from '../format/read';
import { drawSymbols, markedFeatures } from './layers';

/* the name under which this browser keeps whether the maps of NVG data say the labels of their elements (host.shell.look):
   they do unless it was turned off with the button beside the search (Peter, 2026-12-18) */
export const LABELS_LOOK = 'nvg-labels';

const says = (feature: GeoFeature, looked: string): boolean =>
  !looked ||
  Object.values(feature.properties).some(value => String(value).toLowerCase().includes(looked)) ||
  feature.id.toLowerCase().includes(looked);

export const NvgMap = ({
  document,
  size,
  colour,
  base,
  chooseBase,
  picked,
  pick,
  menu,
  up,
  edit,
  choose,
  together,
  labels,
  showLabels,
}: {
  document: NvgDocument;
  /* how large its symbols are drawn, in pixels (layers.ts, sizeSymbols): drawn again when it changes */
  size: number;
  colour: string;
  base: BaseLayer;
  /* opens the menu of the base layers beside the zoom, at a point of the page */
  chooseBase?: (x: number, y: number) => void;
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
  /* whether the labels of the elements show beside them, and turning them on or off (the button beside the search) */
  labels: boolean;
  showLabels: (on: boolean) => void;
}): VNode => {
  const [where, move] = useState<MapAt | null>(null);
  const [search, find] = useState('');
  const [drawn, redraw] = useState(0);
  /* the whole zoom the map shows: its tactical graphics are drawn for it */
  const [zoom, zoomTo] = useState<number | undefined>(undefined);
  const step = zoom === undefined ? undefined : Math.round(zoom);
  useEffect(() => {
    let gone = false;
    void drawSymbols(allOf(document.elements), step).then(came => {
      if (came && !gone) redraw(count => count + 1);
    });
    return () => {
      gone = true;
    };
  }, [document, step, size, labels]);
  const features = useMemo(() => markedFeatures(document, step), [document, drawn, step, size, labels]);
  const looked = search.trim().toLowerCase();
  return (
    <div class="tool nvg">
      <Side>
        <Search value={search} find={find} label="Search these elements" />
        <button
          class={'ib' + (labels ? ' on' : '')}
          data-nvg-labels=""
          aria-pressed={labels}
          title={labels ? 'Hide the labels of the symbols' : 'Show the labels of the symbols'}
          onClick={() => showLabels(!labels)}
        >
          {ico('text-label')}
        </button>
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
              labels,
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
          chooseBase={chooseBase}
          menu={menu}
          together={together}
          zoomed={zoomTo}
          several
          edit={edit}
        >
          <LevelHead up={up} />
        </MapPlane>
      </div>
    </div>
  );
};
