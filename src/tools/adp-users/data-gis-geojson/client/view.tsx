/* What the designer of GeoJSON data looks like: its features as a table or on a map, as the row of views says, with
   the search of them beside the breadcrumbs. A feature that is clicked shows in the Properties, which change it. */
import type { VNode } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import type { GeoDocument } from '../document';
import { LevelHead, Search, Side, wayOfKey, type Shown, type ToolHost } from '../../../../core/client/common/tool/kit';
import { ItemLabel } from '../../../ide/ide-links/client/public';
import { ico } from '../../../ide/ide-symbols/client/public';
import {
  GEOMETRY,
  nameOf,
  propertiesOf,
  says,
  addDrawn,
  erase,
  isDrawing,
  reshape,
} from '../../../libraries/library-geo/public';
import { MapPlane, type MapAt, type MapTogether, DRAW_WAYS } from '../../../libraries/library-geo/client/public';
import type { BaseLayer } from '../../../libraries/library-geo/public';

/* add is what the button under the table does: it adds a point; showMap shows the data on the map, where a way to draw
   is chosen while its table shows */
export const GeoData = ({
  doc,
  shows,
  picked,
  pick,
  locked,
  change,
  way,
  choose,
  colour,
  add,
  showMap,
  base,
  chooseBase,
  together,
  menu,
  up,
  host,
  item,
}: Shown<GeoDocument> & {
  host: ToolHost;
  colour: string;
  add: () => void;
  showMap: () => void;
  base: BaseLayer;
  chooseBase: (x: number, y: number) => void;
  together?: MapTogether;
  /* opens the context menu of a feature ('f.' and its id) or of the map ('') at a point of the page; false where it has
     nothing to offer */
  menu: (x: number, y: number, element: string) => boolean;
}): VNode => {
  const mode = shows === 'map' ? 'map' : 'table';
  const [search, find] = useState('');
  const [where, move] = useState<MapAt | null>(null);
  /* a way to draw that is chosen while the table shows shows the map, where it draws */
  const chosen = useRef(way);
  useEffect(() => {
    if (chosen.current !== way && isDrawing(way) && mode === 'table' && !locked) setTimeout(showMap, 0);
    chosen.current = way;
  }, [way]);
  if (!doc) return <div class="tool"></div>;
  const looked = search.trim().toLowerCase();
  const properties = propertiesOf(doc.features).filter(property => property !== 'name');
  const found = doc.features.filter(feature => says(feature, looked));
  return (
    <div class="tool">
      <Side>
        <Search value={search} find={find} label="Search these features" />
      </Side>
      {mode === 'table' ? (
        <div class="scroll">
          <table class="grid kg-sheet" id="gd-features">
            <thead>
              <tr>
                <th>Name</th>
                <th>Geometry</th>
                {properties.map(property => (
                  <th key={property}>{property}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {found.map(feature => (
                <tr
                  key={feature.id}
                  class={'clk' + (picked === `f.${feature.id}` ? ' on' : '')}
                  data-el={`f.${feature.id}`}
                  data-item={feature.id}
                  onClick={() => pick(`f.${feature.id}`)}
                  onContextMenu={event => {
                    if (!menu(event.clientX, event.clientY, `f.${feature.id}`)) return;
                    event.preventDefault();
                    pick(`f.${feature.id}`);
                  }}
                >
                  <td class="ttl">
                    <span class={'sq c-' + colour}></span>
                    <ItemLabel host={host} item={item} linkKey={String(feature.id)} name={nameOf(feature)} />
                  </td>
                  <td>{GEOMETRY[feature.geometry.type]}</td>
                  {properties.map(property => (
                    <td key={property} class={typeof feature.properties[property] === 'number' ? 'num' : ''}>
                      {String(feature.properties[property] ?? '')}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
            {locked ? (
              ''
            ) : (
              <tfoot>
                <tr class="km-new">
                  <td colSpan={2 + properties.length}>
                    <button id="gd-new" onClick={add}>
                      {ico('plus')}
                      New
                    </button>
                  </td>
                </tr>
              </tfoot>
            )}
          </table>
        </div>
      ) : (
        <div
          class="tbody"
          onKeyDown={event => {
            if ((event.target as Element).closest('input,textarea,select')) return;
            const to = locked ? undefined : wayOfKey(event, DRAW_WAYS);
            if (to) {
              event.preventDefault();
              choose?.(to);
            }
          }}
        >
          <MapPlane
            layers={[
              {
                key: 'f',
                colour,
                labels: true,
                features: doc.features,
                item: feature => String(feature.id),
                faded: looked ? new Set(doc.features.filter(one => !says(one, looked)).map(one => one.id)) : undefined,
              },
            ]}
            where={where}
            move={move}
            picked={picked}
            pick={pick}
            base={base}
            chooseBase={chooseBase}
            together={together}
            menu={(x, y, element) => void menu(x, y, element)}
            several
            edit={
              locked
                ? undefined
                : {
                    way: way ?? '',
                    can: () => true,
                    draw: geometry => {
                      let made = '';
                      void change(
                        doc => void (made = `f.${addDrawn(doc, geometry)}`),
                        () => made,
                      );
                    },
                    reshape: (element, geometry) => void change(doc => reshape(doc, element.slice(2), geometry)),
                    erase: element =>
                      void change(doc => erase(doc, [element.slice(2)]), picked === element ? '' : undefined),
                  }
            }
          >
            <LevelHead up={up} />
          </MapPlane>
        </div>
      )}
    </div>
  );
};
