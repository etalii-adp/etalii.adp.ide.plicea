/* What the tool of NATO Vector Graphics data looks like while it is changed (etalii.adp spec 117, FR-028): its elements
   as a table or on a map, as the row of views says. On the map the Toolbox's ways draw a point, a line and an area, move
   and reshape what is there and erase it; a way to draw chosen while the table shows shows the map, where it draws. */
import type { VNode } from 'preact';
import { useEffect, useRef } from 'preact/hooks';
import type { Shown } from '../../../../core/client/common/tool/kit';
import type { MapEdit, MapTogether } from '../../library-geo/client/public';
import { isDrawing, type BaseLayer } from '../../library-geo/public';
import { withRemoved } from '../format/edit';
import { keyOf, type NvgBox } from './shared';
import { added, drawnXml, reshaped, rewrite } from './operations';
import { NvgMap } from './map';
import { documentOf, Elements } from './rows';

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
  const chosen = useRef(way);
  useEffect(() => {
    if (chosen.current !== way && isDrawing(way) && mode === 'table' && !locked) setTimeout(showMap, 0);
    chosen.current = way;
  }, [way]);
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
          way: way ?? '',
          can: () => true,
          draw: geometry => {
            let made = '';
            void change(
              box => void (made = added(host, item, box, drawnXml(geometry))),
              () => made,
            );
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
