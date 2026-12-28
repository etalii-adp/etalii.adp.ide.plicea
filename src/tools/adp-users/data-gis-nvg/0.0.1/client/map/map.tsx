/* NATO Vector Graphics data on a map (etalii.adp spec 117, FR-023, FR-024, FR-027): every element as a feature of
   library-geo's map, a symbol drawn as its picture by library-mil-sym, once that is loaded (a plain marker until then,
   and where it cannot be drawn), on the base layer its entry says or else the Settings of maps. */
import type { VNode } from 'preact';
import { keyScope, LevelHead, Side, Search, wayOfKey } from '../../../../../../core/client/portal/tool/kit';
import { ico } from '../../../../../ide/ide-symbols/0.0.1/client/public';
import {
  DRAW_WAYS,
  MapPlane,
  type MapEdit,
  type MapTogether,
} from '../../../../../libraries/library-geo/0.0.1/client/public';
import type { BaseLayer } from '../../../../../libraries/library-geo/0.0.1/public';
import type { NvgDocument } from '../../format/read-nvg';
import { says, useNvgMap } from './map';

export const NvgMap = (props: {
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
  edit?: MapEdit | undefined;
  /* chooses a way of the Toolbox by its key (V, P, L, A, E) */
  choose?: ((way: string) => void) | undefined;
  /* the others the data is shared with (spec 102) */
  together?: MapTogether | undefined;
  /* whether the labels of the elements show beside them, and turning them on or off (the button beside the search) */
  labels: boolean;
  showLabels: (on: boolean) => void;
}): VNode => {
  const {
    where,
    move,
    search,
    find,
    zoomTo,
    features,
    looked,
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
  } = useNvgMap(props);

  return (
    <div class="tool nvg">
      <Side>
        <Search value={search} find={find} label="Search these elements" />
        <button
          class={'ib' + (labels ? ' on' : '')}
          data-nvg-labels=""
          aria-pressed={labels}
          title={labels ? 'Hide the labels of the symbols' : 'Show the labels of the symbols'}
          onClick={() => {
            showLabels(!labels);
          }}
        >
          {ico('text-label')}
        </button>
      </Side>
      <div
        class="tbody"
        ref={keyScope({
          keys: event => {
            const to = edit ? wayOfKey(event, DRAW_WAYS) : undefined;
            if (to) {
              choose?.(to);
            }
            return !!to;
          },
        })}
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
