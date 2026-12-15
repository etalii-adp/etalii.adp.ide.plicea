/* What the tool of NATO Vector Graphics data looks like while it is changed (etalii.adp spec 117, FR-028): its elements
   as a table or on a map, as the row of views says. On the map the Toolbox's ways draw a point, a line and an area, move
   and reshape what is there and erase it; a way to draw chosen while the table shows shows the map, where it draws. */
import type { VNode } from 'preact';
import { useEffect, useRef } from 'preact/hooks';
import { SELECT, type Shown } from '../../../../core/client/common/tool/kit';
import type { MapEdit, MapTogether } from '../../library-geo/client/public';
import { AREA, isDrawing, LINE, POINT, type BaseLayer } from '../../library-geo/public';
import { withRemoved } from '../format/edit';
import { keyOf, type NvgBox } from './shared';
import { added, drawnXml, placesOf, reshaped, rewrite } from './operations';
import { NvgMap } from './map';
import { documentOf, Elements } from './rows';
import { entryShape, measuredXml, sizeShown } from './toolbox';
import { symbolSetOf } from './tool-settings';

const WAY_OF = { point: POINT, line: LINE, area: AREA } as const;

/* how long a click waits to be the first of a double click */
const DOUBLE_CLICK = 400;

export const NvgData = ({
  host,
  item,
  doc,
  shows,
  picked,
  pick,
  locked,
  change,
  way,
  choose,
  up,
  colour,
  base,
  chooseBase,
  together,
  menu,
  add,
  showMap,
}: Shown<NvgBox> & {
  colour: string;
  base: BaseLayer;
  chooseBase: (x: number, y: number) => void;
  together?: MapTogether;
  /* opens the context menu of an element (n. and its key, or '' for the map) at a point of the page; false where it has
     nothing to offer */
  menu: (element: string, x: number, y: number) => boolean;
  add: () => void;
  showMap: () => void;
}): VNode => {
  const mode = shows === 'map' ? 'map' : 'table';
  /* an entry of the Toolbox that was clicked is placed on the map with a click, or drawn place by place, a right click
     ending it (ToolboxEntry.draws); then Select is chosen again, as it is with Escape */
  const armed = way && !isDrawing(way) && way !== SELECT && host ? entryShape(way, symbolSetOf(host, item)) : undefined;
  const chosen = useRef(way);
  useEffect(() => {
    const switches = chosen.current !== way && (isDrawing(way) || armed) && mode === 'table' && !locked;
    chosen.current = way;
    if (!switches) return;
    /* an entry that was clicked shows the map only once it is not a double click, which adds it at once (and ends
       its choice) */
    const later = setTimeout(showMap, armed ? DOUBLE_CLICK : 0);
    return () => clearTimeout(later);
  }, [way]);
  useEffect(() => {
    if (!armed) return;
    const key = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') choose?.(SELECT);
    };
    addEventListener('keydown', key);
    return () => removeEventListener('keydown', key);
  }, [!!armed]);
  if (!doc) return <div class="tool nvg"></div>;
  if (mode === 'table')
    return (
      <Elements
        item={item}
        text={doc.text}
        up={up}
        picked={picked}
        pick={pick}
        menu={(element, x, y) => menu(element, x, y)}
        add={locked ? undefined : add}
      />
    );
  const { document, stale } = documentOf(item, doc.text);
  const edit: MapEdit | undefined =
    locked || stale
      ? undefined
      : {
          way: armed ? WAY_OF[armed.geometry] : (way ?? ''),
          least: armed?.least,
          most: armed?.most,
          can: () => true,
          draw: geometry => {
            let made = '';
            const said = armed ? { symbol: armed.symbol, label: armed.label } : {};
            /* a graphic drawn by measures gets them in metres, of a size that fits the map as it shows */
            const measured = armed && measuredXml(armed, placesOf(geometry), sizeShown());
            void change(
              box => void (made = added(host, item, box, measured || drawnXml(geometry, said))),
              () => made,
            );
            if (armed) choose?.(SELECT);
          },
          reshape: (element, geometry) => void rewrite(host, item, change, text => reshaped(text, element, geometry)),
          erase: element =>
            void rewrite(
              host,
              item,
              change,
              text => withRemoved(text, [keyOf(element)]),
              picked === element ? '' : undefined,
            ),
        };
  return (
    <NvgMap
      document={document}
      colour={colour}
      base={base}
      chooseBase={chooseBase}
      picked={picked}
      pick={pick}
      menu={(x, y) => void menu(picked, x, y)}
      up={up}
      edit={edit}
      choose={choose}
      together={together}
    />
  );
};
