/* What the Properties show of an element of NATO Vector Graphics data, and change of it (etalii.adp spec 117, FR-028):
   its label, its symbol (symbol-rows.ts: its code, each part of it, what it stands for), its style, each modifier its
   symbol takes on a row of its own, the place of a point, and its removal. A value the file cannot take is refused in the Problems, and nothing is written. */
import { removes, typed, type PropGroup, type PropSheet, type Sheets } from '../../../../core/client/common/tool/kit';
import { degree, withAttribute, withPlaces, withRemoved, type Settable } from '../format/edit';
import { allOf, type NvgElement } from '../format/read';
import { ELEMENT, keyOf, type NvgBox } from './shared';
import { modifierRows, symbolRows } from './symbol-rows';
import { symbolSetOf } from './tool-settings';
import { remade } from './operations';
import { documentOf } from './rows';
import { symbolNameOf } from './layers';

const BY_X_Y = new Set(['point', 'text']);

/* what an element is called where it shows */
export const calledOf = (element: NvgElement): string =>
  element.label ?? element.modifiers.T ?? element.content?.trim() ?? element.key;

export function elementSheet(box: NvgBox, element: string, sheets: Sheets<NvgBox>): PropSheet | null {
  if (!element.startsWith(ELEMENT)) return null;
  const key = keyOf(element);
  const { document } = documentOf(sheets.item, box.text);
  const found = allOf(document.elements).find(one => one.key === key);
  if (!found) return null;
  const { change, locked, host, item } = sheets;
  const refuse = (message: string): void => host.problems.failed(item, message);
  const edit = (make: (text: string) => string, pick?: string): void =>
    void change(doc => void remade(host, item, doc, make), pick);
  const set = (name: Settable, value: string): void => edit(text => withAttribute(text, key, name, value.trim()));
  const style = found.attributes.find(one => one.name === 'style')?.value ?? '';
  const place = found.places[0];
  const groups: (PropGroup | ReturnType<typeof removes>)[] = [
    [
      'Element',
      [
        ['Type', found.type],
        ['Key', found.key],
        ['Label', typed(found.label ?? '', value => set('label', value), locked)],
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
          write: value => set('symbol', value),
          refuse,
          redraw: () => host.shell.redraw({ sheet: true }),
          standsFor: symbolNameOf(found),
        }),
        ['Style', typed(style, value => set('style', value), locked)],
      ],
    ],
    [
      'Modifiers',
      modifierRows({
        scheme: found.symbol?.scheme,
        code: found.symbol?.code,
        modifiers: found.modifiers,
        locked,
        set: value => set('modifiers', value),
        refuse,
        redraw: () => host.shell.redraw({ sheet: true }),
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
                if (!value.trim() || !Number.isFinite(x) || x < -180 || x > 180)
                  return refuse(`The longitude of ${calledOf(found)} is a number from -180 to 180, not "${value}".`);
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
                if (!value.trim() || !Number.isFinite(y) || y < -90 || y > 90)
                  return refuse(`The latitude of ${calledOf(found)} is a number from -90 to 90, not "${value}".`);
                edit(text => withPlaces(text, key, [[place[0], y]]));
              },
              locked,
            ),
          ],
        ],
      ],
    removes('this element', () => edit(text => withRemoved(text, [key]), ''), locked),
  ];
  return { icon: 'flag', title: calledOf(found), subtitle: found.type, groups };
}
