/* What the Properties show of an element of NATO Vector Graphics data, and change of it (etalii.adp spec 117, FR-028):
   its label, its symbol (symbol-rows.ts: its code, each part of it, what it stands for), its style, each modifier its
   symbol takes on a row of its own, the place of a point, and its removal. A value the file cannot take is refused in the Problems, and nothing is written. */
import {
  numbered,
  removes,
  typed,
  type PropGroup,
  type PropRow,
  type PropSheet,
  type Sheets,
} from '../../../../../core/client/portal/tool/kit';
import { degree, withAttribute, withPlaces, withRemoved, type Settable } from '../format/edit';
import { allOf } from '../format/read-nvg';
import type { Measure, NvgElement } from '../format/read';
import { ELEMENT, keyOf, type NvgBox } from './shared';
import { modifierRows, symbolRows } from './symbol-rows';
import { symbolSetOf } from './tool-settings';
import { remade } from './operations';
import { documentOf } from './rows';
import { MEASURED_MODIFIERS, symbolNameOf } from './map/layers';

const BY_X_Y = new Set(['point', 'text']);
/* the measures of the shapes NVG gives by a center or a line and measures, as the Properties name them: meters, and
   degrees clockwise from north for an angle */
const MEASURES: Readonly<Record<string, ReadonlyArray<readonly [Measure, string, 'm' | 'deg']>>> = {
  circle: [['r', 'Radius (m)', 'm']],
  ellipse: [
    ['rx', 'Half axis east (m)', 'm'],
    ['ry', 'Half axis north (m)', 'm'],
    ['rotation', 'Rotation (°)', 'deg'],
  ],
  rect: [
    ['rx', 'Half width (m)', 'm'],
    ['ry', 'Half height (m)', 'm'],
    ['rotation', 'Rotation (°)', 'deg'],
  ],
  arcband: [
    ['minr', 'Inner range (m)', 'm'],
    ['maxr', 'Outer range (m)', 'm'],
    ['startangle', 'From azimuth (°)', 'deg'],
    ['endangle', 'To azimuth (°)', 'deg'],
  ],
  corridor: [['width', 'Width (m)', 'm']],
};

/* what an element is called where it shows */
export const calledOf = (element: NvgElement): string =>
  element.label ?? element.modifiers.T ?? element.content?.trim() ?? element.key;

/* The property sheet of an element of an NVG drawing, or nothing where the element is not one. */
export function elementSheet(box: NvgBox, element: string, sheets: Sheets<NvgBox>): PropSheet | null {
  if (!element.startsWith(ELEMENT)) {
    return null;
  }
  const key = keyOf(element);
  const { document } = documentOf(sheets.item, box.text);
  const found = allOf(document.elements).find(one => one.key === key);
  if (!found) {
    return null;
  }
  const { change, locked, host, item } = sheets;
  const refuse = (message: string): void => {
    host.problems.failed(item, message);
  };
  const edit = (make: (text: string) => string, pick?: string): void =>
    void change(doc => void remade(host, item, doc, make), pick);
  const set = (name: Settable, value: string): void => {
    edit(text => withAttribute(text, key, name, value.trim()));
  };
  const style = found.attributes.find(one => one.name === 'style')?.value ?? '';
  const place = found.places[0];
  const groups: Array<PropGroup | ReturnType<typeof removes>> = [
    [
      'Element',
      [
        ['Type', found.type],
        ['Key', found.key],
        [
          'Label',
          typed(
            found.label ?? '',
            value => {
              set('label', value);
            },
            locked,
          ),
        ],
      ],
    ],
    [
      'Symbol',
      [
        ...symbolRows({
          scheme: found.symbol?.scheme,
          code: found.symbol?.code,
          set: symbolSetOf(host, item),
          locked,
          write: value => {
            set('symbol', value);
          },
          refuse,
          redraw: () => {
            host.shell.redraw({ sheet: true });
          },
          standsFor: symbolNameOf(found),
        }),
        [
          'Style',
          typed(
            style,
            value => {
              set('style', value);
            },
            locked,
          ),
        ],
      ],
    ],
    !!MEASURES[found.type] && ['Measures', measureRows(found)],
    [
      'Modifiers',
      modifierRows({
        scheme: found.symbol?.scheme,
        code: found.symbol?.code,
        modifiers: found.modifiers,
        locked,
        set: value => {
          set('modifiers', value);
        },
        refuse,
        redraw: () => {
          host.shell.redraw({ sheet: true });
        },
        besides: MEASURED_MODIFIERS[found.type],
      }),
    ],
    !!place &&
      BY_X_Y.has(found.type) && [
        'Place',
        [
          [
            'Longitude',
            typed(
              degree(place[0]),
              value => {
                const x = Number(value);
                if (!value.trim() || !Number.isFinite(x) || x < -180 || x > 180) {
                  refuse(`The longitude of ${calledOf(found)} is a number from -180 to 180, not "${value}".`);
                  return;
                }
                edit(text => withPlaces(text, key, [[x, place[1]]]));
              },
              locked,
            ),
          ],
          [
            'Latitude',
            typed(
              degree(place[1]),
              value => {
                const y = Number(value);
                if (!value.trim() || !Number.isFinite(y) || y < -90 || y > 90) {
                  refuse(`The latitude of ${calledOf(found)} is a number from -90 to 90, not "${value}".`);
                  return;
                }
                edit(text => withPlaces(text, key, [[place[0], y]]));
              },
              locked,
            ),
          ],
        ],
      ],
    removes(
      'this element',
      () => {
        edit(text => withRemoved(text, [key]), '');
      },
      locked,
    ),
  ];
  return { icon: 'flag', title: calledOf(found), subtitle: found.type, groups };

  /* a measure of the shape, as a number: a length more than 0 (an inner range 0 or more), an angle from 0 to 360 */
  function measureRows(element: NvgElement): PropRow[] {
    return (MEASURES[element.type] ?? []).map(([measure, label, unit]): PropRow => {
      const now = element.measures[measure];
      const least = unit === 'deg' || measure === 'minr' ? 0 : undefined;
      return [
        label,
        numbered(
          now === undefined ? '' : String(now),
          value => {
            const number = Number(value);
            const fits =
              value.trim() !== '' &&
              Number.isFinite(number) &&
              (unit === 'deg' ? number >= 0 && number <= 360 : least === 0 ? number >= 0 : number > 0);
            if (!fits) {
              refuse(
                `The ${label.replace(/ \(.*\)$/, '').toLowerCase()} of ${calledOf(element)} is ${unit === 'deg' ? 'a number of degrees from 0 to 360' : least === 0 ? 'a number of meters, 0 or more' : 'a number of meters more than 0'}, not "${value}".`,
              );
              return;
            }
            edit(text => withAttribute(text, key, measure, String(number)));
          },
          locked,
          { min: least ?? 0, ...(unit === 'deg' ? { max: 360 } : {}), step: unit === 'deg' ? 1 : 0.1 },
        ),
      ];
    });
  }
}
