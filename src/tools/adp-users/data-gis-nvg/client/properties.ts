/* What the Properties show of an element of NATO Vector Graphics data, and change of it (etalii.adp spec 117, FR-028):
   its label, its symbol (one of the common ones, or any code of a scheme), the modifiers and style of it, the place of
   a point, and its removal. A value the file cannot take is refused in the Problems, and nothing is written. */
import {
  choice,
  removes,
  typed,
  type PropGroup,
  type PropRow,
  type PropSheet,
  type Sheets,
} from '../../../../core/client/common/tool/kit';
import { schemeOf } from '../../library-mil-sym/public';
import { degree, withAttribute, withPlaces, withRemoved, type Settable } from '../format/edit';
import { allOf, type NvgElement } from '../format/read';
import { COMMON_SYMBOLS, ELEMENT, keyOf, type NvgBox } from './shared';
import { remade } from './operations';
import { documentOf } from './rows';
import { symbolNameOf } from './layers';

const SYMBOL = /^[a-zA-Z0-9]+:\S+$/;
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
  const symbol = found.symbol ? `${found.symbol.scheme}:${found.symbol.code}` : '';
  const modifiers = Object.entries(found.modifiers)
    .map(([name, value]) => `${name}:${value}`)
    .join(';');
  const style = found.attributes.find(one => one.name === 'style')?.value ?? '';
  const common = COMMON_SYMBOLS.some(one => one.code === symbol);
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
        [
          'Common',
          choice(
            common ? symbol : '',
            [
              ['', common || !symbol ? 'None' : 'Another'],
              ...COMMON_SYMBOLS.map(one => [one.code, one.label] as const),
            ],
            value => set('symbol', value),
            locked,
          ),
        ],
        [
          'Code',
          typed(
            symbol,
            value => {
              if (value.trim() && !SYMBOL.test(value.trim()))
                return refuse(
                  `"${value}" is no symbol: a symbol is a scheme and a code, as app6d:10031000001211000000.`,
                );
              set('symbol', value);
            },
            locked,
          ),
        ],
        ...(found.symbol && symbolNameOf(found) ? [['Stands for', symbolNameOf(found)!] as PropRow] : []),
        ...(found.symbol ? [['Standard', schemeOf(found.symbol.scheme)?.label ?? found.symbol.scheme] as PropRow] : []),
        [
          'Modifiers',
          typed(
            modifiers,
            value => {
              if (value.trim() && !value.split(';').every(one => /^[^:;]+:[^;]*$/.test(one.trim())))
                return refuse(
                  `"${value}" are no modifiers: they are name:value pairs separated by ;, as T:1-1;H:Ready.`,
                );
              set('modifiers', value);
            },
            locked,
          ),
        ],
        ['Style', typed(style, value => set('style', value), locked)],
      ],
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
