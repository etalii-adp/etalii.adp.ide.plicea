/* The sheet of a feature of GeoJSON data, which the data's own tool shows and a map shows of the features of its
   layers. */
import {
  removes,
  typed,
  type DeepReadonly,
  type PropRow,
  type PropSheet,
  type Sheets,
} from '../../../../../core/client/common/tool/kit';
import type { GeoDocument, GeoFeature, GeoValue } from '../geojson';
import { GEOMETRY, nameOf, placesOf, propertiesOf } from '../geo';
import { present } from '../../../../../core/platform/present';
import { drop } from '../../../../../core/platform/drop';

/* what was typed for a property: a number or yes and no where it reads as one, and nothing for nothing */
const valueOf = (text: string): GeoValue | undefined => {
  const said = text.trim();
  if (said === '') {
    return undefined;
  }
  if (said === 'true' || said === 'false') {
    return said === 'true';
  }
  return Number.isFinite(Number(said)) ? Number(said) : said;
};
/* a place as a number of six decimals, which is about a hand's width */
const degrees = (value: number): string => String(Math.round(value * 1e6) / 1e6);

/* The sheet of a feature: what it is called, what it is, where it is, and its properties, which are those the
   features of its collection have. layer is the layer it shows in, where it shows on a map. */
export function featureSheet(
  doc: DeepReadonly<GeoDocument>,
  id: string,
  sheets: Sheets<GeoDocument>,
  layer?: string,
): PropSheet | null {
  const feature = doc.features.find(one => one.id === id);
  if (!feature) {
    return null;
  }
  const { change, locked } = sheets;
  const mine = (doc: GeoDocument): GeoFeature =>
    present(
      doc.features.find(one => one.id === id),
      'doc.features.find(one => one.id === id)',
    );
  const { geometry } = feature;
  const set = (property: string, text: string): void =>
    void change(doc => {
      const value = valueOf(text);
      if (value === undefined) {
        drop(mine(doc).properties, property);
      } else {
        mine(doc).properties[property] = value;
      }
    });
  /* a point is put somewhere else by its longitude and latitude */
  const put = (which: 0 | 1, text: string): void => {
    const value = Number(text);
    const most = which ? 90 : 180;
    if (text.trim() === '' || !Number.isFinite(value) || Math.abs(value) > most) {
      return;
    }
    void change(doc => {
      const { geometry } = mine(doc);
      if (geometry.type === 'Point') {
        geometry.coordinates[which] = value;
      }
    });
  };
  const where: PropRow[] =
    geometry.type === 'Point'
      ? [
          [
            'Longitude',
            typed(
              degrees(geometry.coordinates[0]),
              text => {
                put(0, text);
              },
              locked,
            ),
          ],
          [
            'Latitude',
            typed(
              degrees(geometry.coordinates[1]),
              text => {
                put(1, text);
              },
              locked,
            ),
          ],
        ]
      : [['Drawn through', `${placesOf(geometry).length} places`]];
  return {
    icon: 'pin',
    title: nameOf(feature),
    subtitle: layer ?? 'Feature',
    groups: [
      [
        'Feature',
        [
          [
            'Name',
            typed(
              String(feature.properties.name ?? ''),
              text => {
                set('name', text);
              },
              locked,
            ),
          ],
          ['Geometry', GEOMETRY[geometry.type]],
          ['Id', feature.id],
        ],
      ],
      ['Place', where],
      [
        'Properties',
        propertiesOf(doc.features)
          .filter(property => property !== 'name')
          .map((property): PropRow => [
            property,
            typed(
              String(feature.properties[property] ?? ''),
              text => {
                set(property, text);
              },
              locked,
            ),
          ]),
      ],
      removes(
        'feature',
        () =>
          void change(doc => {
            doc.features = doc.features.filter(one => one.id !== id);
          }, ''),
        locked,
      ),
    ],
  };
}
