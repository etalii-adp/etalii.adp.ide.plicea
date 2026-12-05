/* What the designer of GeoJSON data looks like: its features as a table or on a map, as the row of views says, with
   the search of them beside the breadcrumbs. A feature that is clicked shows in the Properties, which change it. */
import type { VNode } from 'preact';
import { useState } from 'preact/hooks';
import { ico } from '../../../common/icons.tsx';
import type { DeepReadonly } from '../../../common/ide/types';
import { nameOf, propertiesOf } from '../../../common/ide/tools/geo';
import { GEOMETRY } from '../../../common/ide/tools/map';
import { MapPlane, type MapAt } from '../../../common/ide/tools/map.tsx';
import type { Shown } from '../../../common/ide/tools/shared';
import { Search, Side } from '../../../common/ide/tools/shared.tsx';
import type { GeoDocument, GeoFeature } from './tools-document';

/* whether a feature says what is looked for, in any of its properties */
export const says = (feature: DeepReadonly<GeoFeature>, looked: string): boolean =>
  !looked ||
  [feature.id, ...Object.values(feature.properties)].some(value => String(value).toLowerCase().includes(looked));

/* add is what the button under the table does: it adds a point */
export const GeoData = ({
  doc,
  shows,
  picked,
  pick,
  locked,
  colour,
  add,
}: Shown<GeoDocument> & { colour: string; add: () => void }): VNode => {
  const mode = shows === 'map' ? 'map' : 'table';
  const [search, find] = useState('');
  const [where, move] = useState<MapAt | null>(null);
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
                  onClick={() => pick(`f.${feature.id}`)}
                >
                  <td class="ttl">
                    <span class={'sq c-' + colour}></span>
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
        <div class="tbody">
          <MapPlane
            layers={[
              {
                key: 'f',
                colour,
                labels: true,
                features: doc.features,
                faded: looked ? new Set(doc.features.filter(one => !says(one, looked)).map(one => one.id)) : undefined,
              },
            ]}
            where={where}
            move={move}
            picked={picked}
            pick={pick}
          />
        </div>
      )}
    </div>
  );
};
