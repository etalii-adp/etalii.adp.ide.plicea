/* What the tool of NATO Vector Graphics data looks like while it is changed (etalii.adp spec 117, FR-028): its elements
   as a table or on a map, as the row of views says. On the map the Toolbox's ways draw a point, a line and an area, move
   and reshape what is there and erase it; a way to draw chosen while the table shows shows the map, where it draws. */
import type { VNode } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { SELECT, type Shown } from '../../../../core/client/common/tool/kit';
import type { MapEdit, MapTogether } from '../../../libraries/library-geo/client/public';
import { isDrawing, type BaseLayer } from '../../../libraries/library-geo/public';
import { anchorGuide, graphicFigure, scaleAt } from '../../../libraries/library-mil-sym/client/public';
import { withRemoved } from '../format/edit';
import { keyOf, type NvgBox } from './shared';
import { added, drawnXml, placesOf, reshaped, rewrite } from './operations';
import { LABELS_LOOK } from './map';
import { NvgMap } from './map.tsx';
import { documentOf } from './rows';
import { Elements } from './rows.tsx';
import { entryShape, measuredXml, sizeShown } from './toolbox';
import { DEFAULT_SYMBOL_SIZE, drawingHintsOf, symbolSetOf, symbolSizeOf } from './tool-settings';
import { labelSymbols, sizeSymbols } from './layers';
import { viewWith, WAY_OF, DOUBLE_CLICK } from './opened';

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
  /* what the standard says of the places of the graphic armed, in the order they are clicked, as mil-sym-ts documents
     it (Peter, 2026-12-15: placing the main attack was "tediously difficult") */
  const [guide, guided] = useState<{ symbol: string; text: string } | null>(null);
  const symbol = armed && armed.geometry !== 'point' && !armed.measured ? armed.symbol : undefined;
  /* the hint is said only where the settings of the tool ask for it (Drawing hints) */
  const hints = !!host && drawingHintsOf(host);
  useEffect(() => {
    if (!symbol || !hints || guide?.symbol === symbol) return;
    let current = true;
    const colon = symbol.indexOf(':');
    void anchorGuide(symbol.slice(0, colon), symbol.slice(colon + 1)).then(
      text => current && guided(text ? { symbol, text } : null),
    );
    return () => void (current = false);
  }, [symbol, hints]);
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
  /* whether the map says the labels of its elements, as this browser keeps it (the button beside the search) */
  const [labels, shownLabels] = useState(() => host?.shell.looked(LABELS_LOOK) !== false);
  if (!doc) return <div class="tool nvg"></div>;
  if (mode === 'table')
    return (
      <Elements
        host={host}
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
          guide: hints && symbol && guide?.symbol === symbol ? guide.text : undefined,
          /* the graphic is seen taking shape while its places are clicked, drawn as it will be */
          preview: symbol
            ? (places, zoom) => {
                const colon = symbol.indexOf(':');
                const ys = places.map(place => place[1]);
                return graphicFigure(
                  symbol.slice(0, colon),
                  symbol.slice(colon + 1),
                  places,
                  {},
                  scaleAt(Math.max(0, Math.round(zoom)), (Math.min(...ys) + Math.max(...ys)) / 2),
                );
              }
            : undefined,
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
  /* the symbols are drawn as large as the settings of the tool say (Symbol size) */
  const size = host ? symbolSizeOf(host) : DEFAULT_SYMBOL_SIZE;
  sizeSymbols(size);
  labelSymbols(labels);
  return (
    <NvgMap
      document={document}
      size={size}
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
      labels={labels}
      showLabels={on => {
        shownLabels(on);
        host?.shell.look(LABELS_LOOK, on);
      }}
    />
  );
};

/* the tool, drawn with this template */
export const view = viewWith({ NvgData });
