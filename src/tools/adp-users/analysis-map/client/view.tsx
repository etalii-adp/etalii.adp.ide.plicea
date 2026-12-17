/* What a map view looks like: beside the breadcrumbs the search of its features, over it the filter of one of its layers, and under that the map, with the box of its layers at the top
   right, or the table of what that layer keeps. A layer or a feature that is clicked shows in the Properties. */
import type { VNode } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { LAYER_COLOURS, type MapDocument } from '../document';
import { Leads, LevelHead, Nothing, Search, Side, wayOfKey, type Shown } from '../../../../core/client/common/tool/kit';
import { ItemLabel } from '../../../ide/ide-links/client/public';
import { ico } from '../../../ide/ide-symbols/client/public';
import { GEOMETRY, linkOf, nameOf, propertiesOf, says } from '../../library-geo/public';
import { MapPlane, type MapAt, type MapEdit, type MapTogether, DRAW_WAYS } from '../../library-geo/client/public';
import type { BaseLayer } from '../../library-geo/public';
import type { ReadLayer } from './layers';

/* the colours a layer can have; the layers of a map get them by turns */
export const COLOURS = LAYER_COLOURS;
/* how wide the box of the layers is on the map, with the room at its sides */
const LAYERS_WIDE = 284;
/* layers is what the layers of the map hold and keep, where is where the map was left, null for a map that shows
   everything it has, and remember is told where it is taken; edit changes the features in the data of the layers, where
   it can */
export interface MapShown extends Shown<MapDocument> {
  layers: readonly ReadLayer[];
  where: MapAt | null;
  remember: (where: MapAt | null) => void;
  edit?: MapEdit;
  base: BaseLayer;
  /* what is wrong with the base layer the map view chose, which the Problems list */
  baseWrong?: string;
  chooseBase: (x: number, y: number) => void;
  /* what the map shows of the others while it is shared (spec 102), and its context menu */
  together?: MapTogether;
  menu?: (x: number, y: number, element: string) => void;
  /* told the zoom the map shows (MapPlane) */
  zoomed?: (zoom: number) => void;
}

export const MapView = ({
  host,
  doc,
  shows,
  layers,
  picked,
  pick,
  open,
  locked,
  change,
  up,
  where,
  remember,
  edit,
  choose,
  item,
  base,
  baseWrong,
  chooseBase,
  together,
  menu,
  zoomed,
}: MapShown): VNode => {
  const [at, take] = useState<MapAt | null>(where);
  const [search, find] = useState('');
  /* a base layer the map cannot show is listed in the Problems while it shows, and picking it there shows the Properties of the map, where another is chosen */
  useEffect(() =>
    host.problems.report(item, baseWrong ? [{ severity: 'warning', message: baseWrong, select: () => pick('') }] : []),
  );
  useEffect(() => () => host.problems.report(item, []), [item.id]);
  if (!doc || !layers.length)
    return (
      <Nothing says="This map view has no layers yet. The Toolbox adds one.">
        <LevelHead up={up} />
      </Nothing>
    );
  const move = (to: MapAt | null): void => {
    remember(to);
    take(to);
  };
  /* the layer the filter and the table are of: the one that is marked, the one of the feature that is marked, or the
     first */
  const marked = /^[lf]\.(\d+)/.exec(picked);
  const of = layers[marked ? Number(marked[1]) : 0] ?? layers[0];
  const mode = shows === 'table' ? 'table' : 'map';
  const looked = search.trim().toLowerCase();
  const properties = propertiesOf(of.all).filter(property => property !== 'name');
  return (
    <div class="tool">
      <Side>
        <Search value={search} find={find} label="Search the features of this map" />
      </Side>
      <div class="tb gm-ask">
        <select
          class="in"
          id="gm-layer"
          aria-label="The layer the filter is of"
          value={String(of.at)}
          onChange={event => pick(`l.${event.currentTarget.value}`)}
        >
          {layers.map(one => (
            <option key={one.at} value={String(one.at)}>
              {one.layer.name}
            </option>
          ))}
        </select>
        <input
          key={of.at}
          class={'in mono' + (of.wrong ? ' gm-bad' : '')}
          id="gm-filter"
          aria-label="The filter of this layer"
          placeholder="Keep its features to, as: name CONTAINS 'north' AND near('A place', 2)"
          spellcheck={false}
          disabled={locked}
          value={of.layer.filter ?? ''}
          onChange={event => {
            const filter = event.currentTarget.value.trim();
            void change(doc => void (doc.layers[of.at].filter = filter || undefined));
          }}
        />
      </div>
      {mode === 'map' ? (
        <div
          class="tbody"
          onKeyDown={event => {
            if ((event.target as Element).closest('input,textarea,select')) return;
            const to = edit ? wayOfKey(event, DRAW_WAYS) : undefined;
            if (to) {
              event.preventDefault();
              choose?.(to);
            } else if (edit && (event.key === 'Delete' || event.key === 'Backspace') && picked.startsWith('f.')) {
              /* a feature that is marked is taken out of its data */
              event.preventDefault();
              edit.erase(picked);
            }
          }}
        >
          <MapPlane
            layers={layers
              .filter(one => !one.layer.hidden)
              .map(one => ({
                key: `f.${one.at}`,
                colour: one.layer.colour,
                labels: !!one.layer.labels,
                features: one.kept,
                /* a feature is an item of the data of its layer, which other documents name by its id (ide-links) */
                item: one.source ? feature => linkOf(one.source!, feature).id : undefined,
                faded: looked
                  ? new Set(one.kept.filter(feature => !says(feature, looked)).map(feature => feature.id))
                  : undefined,
              }))}
            where={at}
            move={move}
            picked={picked}
            pick={pick}
            clear={LAYERS_WIDE}
            edit={edit}
            base={base}
            chooseBase={locked ? undefined : chooseBase}
            together={together}
            menu={menu}
            zoomed={zoomed}
          >
            <LevelHead up={up} />
            <div class="gm-layers" id="gm-layers">
              {layers.map(one => (
                <div
                  key={one.at}
                  class={'gm-layer' + (picked === `l.${one.at}` ? ' on' : '') + (one.layer.hidden ? ' off' : '')}
                  data-el={`l.${one.at}`}
                  data-item={one.layer.id}
                  onClick={() => pick(`l.${one.at}`)}
                  onContextMenu={event => {
                    /* Link, with an item of another document (ide-links) */
                    const link = host.links.entry(
                      item,
                      one.layer.id ?? `@l.${one.at}`,
                      locked ? 'The map cannot be changed.' : null,
                    );
                    if (!link) return;
                    event.preventDefault();
                    event.stopPropagation();
                    pick(`l.${one.at}`);
                    host.shell.menu([link], event.clientX, event.clientY);
                  }}
                >
                  <button
                    class="ib"
                    data-eye={one.at}
                    title={one.layer.hidden ? 'Show this layer' : 'Hide this layer'}
                    aria-pressed={!one.layer.hidden}
                    disabled={locked}
                    onClick={event => {
                      event.stopPropagation();
                      void change(doc => void (doc.layers[one.at].hidden = one.layer.hidden ? undefined : true));
                    }}
                  >
                    {ico(one.layer.hidden ? 'eyeoff' : 'eye')}
                  </button>
                  <span class={'sq c-' + one.layer.colour}></span>
                  <span class="gm-called">
                    <ItemLabel host={host} item={item} linkKey={one.layer.id} name={one.layer.name} />
                  </span>
                  {one.layer.filter ? <span title={one.layer.filter}>{ico('filter')}</span> : ''}
                  <Leads host={host} to={one.item} open={open} short />
                  {one.wrong ? <div class="gm-wrong">{one.wrong}</div> : ''}
                </div>
              ))}
            </div>
          </MapPlane>
        </div>
      ) : of.wrong ? (
        <div class="hint gm-wrong">{of.wrong}</div>
      ) : (
        <div class="scroll">
          <table class="grid kg-sheet" id="gm-rows">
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
              {of.kept
                .filter(feature => says(feature, looked))
                .map(feature => (
                  <tr
                    key={feature.id}
                    class={'clk' + (picked === `f.${of.at}.${feature.id}` ? ' on' : '')}
                    data-el={`f.${of.at}.${feature.id}`}
                    onClick={() => pick(`f.${of.at}.${feature.id}`)}
                  >
                    <td class="ttl">
                      <span class={'sq c-' + of.layer.colour}></span>
                      {nameOf(feature)}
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
          </table>
        </div>
      )}
    </div>
  );
};
