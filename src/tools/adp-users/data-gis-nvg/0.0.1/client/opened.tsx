/* What the tool of NATO Vector Graphics data looks like while it is changed (etalii.adp spec 117, FR-028): its elements
   as a table or on a map, as the row of views says. On the map the Toolbox's ways draw a point, a line and an area, move
   and reshape what is there and erase it; a way to draw chosen while the table shows shows the map, where it draws. */
import type { VNode } from 'preact';
import type { Shown } from '../../../../../core/client/portal/tool/kit';
import type { MapTogether } from '../../../../libraries/library-geo/0.0.1/client/public';
import type { BaseLayer } from '../../../../libraries/library-geo/0.0.1/public';
import type { NvgBox } from './shared';
import { LABELS_LOOK } from './map/map';
import { NvgMap } from './map/map.tsx';
import { Elements } from './rows.tsx';
import { viewWith, useNvgData } from './opened';

export const NvgData = (
  props: Shown<NvgBox> & {
    colour: string;
    base: BaseLayer;
    chooseBase: (x: number, y: number) => void;
    together?: MapTogether;
    /* opens the context menu of an element (n. and its key, or '' for the map) at a point of the page; false where it has
     nothing to offer */
    menu: (element: string, x: number, y: number) => boolean;
    add: () => void;
    showMap: () => void;
  },
): VNode => {
  const shown = useNvgData(props);
  if (shown.stop === 0) {
    return <div class="tool nvg"></div>;
  }
  if (shown.stop === 1) {
    const { host, item, doc, picked, pick, locked, up, menu, add } = shown;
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
  }
  const {
    host,
    picked,
    pick,
    choose,
    up,
    colour,
    base,
    chooseBase,
    together,
    menu,
    labels,
    shownLabels,
    document,
    edit,
    size,
  } = shown;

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
        host.shell.look(LABELS_LOOK, on);
      }}
    />
  );
};

/* the tool, drawn with this template */
export const view = viewWith({ NvgData });
