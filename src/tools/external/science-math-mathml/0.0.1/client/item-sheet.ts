/* What the Properties say of an item of a formula, selected while typing (etalii.adp spec 121, FR-036, FR-037): its text
   and the presentation MathML gives it: its variant, colour, background, size, for an operator its form, stretchiness,
   spacing and limits, for a fraction its line, for a table its alignment and lines, and its intent. Every change is one
   step of Undo, and a property left at its default is not written. */
import {
  type Choice,
  type PropGroup,
  type PropRow,
  type PropSheet,
  type Sheets,
  choice,
  typed,
} from '../../../../../core/client/portal/tool/kit';
import type { MmlBox } from '../document';
import {
  type Item,
  type Sheet,
  linearOf,
  pathOfKey,
  rowAt,
  stepOf,
  withFormula,
} from '../../../../libraries/library-math/0.0.1/public';
import { type ItemPlace, changeBy } from '../../../../libraries/library-math/0.0.1/client/public';
import { withAttribute } from '../format/edit';
import { editedSheet } from './shared';
import { present } from '../../../../../core/platform/present';

const VARIANTS: readonly Choice[] = [
  ['', 'As usual'],
  ['normal', 'Upright'],
  ['italic', 'Italic'],
  ['bold', 'Bold'],
  ['bold-italic', 'Bold italic'],
  ['double-struck', 'Double-struck (ℝ)'],
  ['script', 'Script'],
  ['fraktur', 'Fraktur'],
  ['sans-serif', 'Sans-serif'],
  ['monospace', 'Monospace'],
];
const FORMS: readonly Choice[] = [
  ['', 'As placed'],
  ['prefix', 'Prefix'],
  ['infix', 'Infix'],
  ['postfix', 'Postfix'],
];
const TRUTH: readonly Choice[] = [
  ['', 'As usual'],
  ['true', 'Yes'],
  ['false', 'No'],
];
const ALIGNS: readonly Choice[] = [
  ['', 'Centre'],
  ['left', 'Left'],
  ['right', 'Right'],
  ['left right', 'Left, right'],
  ['right left', 'Right, left'],
];
const LINES: readonly Choice[] = [
  ['', 'None'],
  ['solid', 'Solid'],
  ['dashed', 'Dashed'],
];

/* what an item is, in words */
const itemSaid = (item: Item): string =>
  item.kind === 'token'
    ? `${{ mi: 'Identifier', mn: 'Number', mo: 'Operator', mtext: 'Text', ms: 'String', mspace: 'Space' }[item.tag]} ${item.text}`
    : item.kind === 'raw'
      ? `${item.name}, kept as written`
      : `${present(item.shape[0], 'item.shape[0]').toUpperCase()}${item.shape.slice(1)}`;

/* the sheet of one item of a formula: what MathML lets be said of how it looks */
export function itemSheet(sheet: Sheet, part: ItemPlace, sheets: Sheets<MmlBox>): PropSheet | null {
  const found = stepOf(sheet, part.step);
  if (!found) {
    return null;
  }
  const path = pathOfKey(part.path);
  const item = rowAt(found.step.formula, path)?.[part.at];
  if (!item || item.kind === 'raw') {
    return null;
  }
  const { locked } = sheets;
  const set = (name: string) => (value: string) =>
    void changeBy(
      { edited: editedSheet },
      sheets,
      now => {
        const there = stepOf(now, part.step);
        if (!there) {
          throw new Error('The step is no longer there.');
        }
        return withFormula(now, part.step, withAttribute(there.step.formula, path, part.at, name, value.trim()));
      },
      `${part.step}@${part.path}#${part.at}`,
    );
  const value = (name: string): string => item.attributes[name] ?? '';
  const rows: PropRow[] = [
    ['Variant', choice(value('mathvariant'), VARIANTS, set('mathvariant'), locked)],
    ['Colour', typed(value('mathcolor'), set('mathcolor'), locked)],
    ['Background', typed(value('mathbackground'), set('mathbackground'), locked)],
    ['Size', typed(value('mathsize'), set('mathsize'), locked)],
    ['Display style', choice(value('displaystyle'), TRUTH, set('displaystyle'), locked)],
    ['Intent', typed(value('intent'), set('intent'), locked)],
  ];
  const groups: PropGroup[] = [['Look', rows]];
  if (item.kind === 'token' && item.tag === 'mo') {
    groups.push([
      'Operator',
      [
        ['Form', choice(value('form'), FORMS, set('form'), locked)],
        ['Stretchy', choice(value('stretchy'), TRUTH, set('stretchy'), locked)],
        ['Large', choice(value('largeop'), TRUTH, set('largeop'), locked)],
        ['Moves its limits', choice(value('movablelimits'), TRUTH, set('movablelimits'), locked)],
        ['Space before', typed(value('lspace'), set('lspace'), locked)],
        ['Space after', typed(value('rspace'), set('rspace'), locked)],
      ],
    ]);
  }
  if (item.kind === 'box' && item.shape === 'frac') {
    groups.push(['Fraction', [['Line thickness', typed(value('linethickness'), set('linethickness'), locked)]]]);
  }
  if (item.kind === 'box' && item.shape === 'table') {
    groups.push([
      'Table',
      [
        ['Columns aligned', choice(value('columnalign'), ALIGNS, set('columnalign'), locked)],
        ['Column lines', choice(value('columnlines'), LINES, set('columnlines'), locked)],
        ['Row lines', choice(value('rowlines'), LINES, set('rowlines'), locked)],
        ['Frame', choice(value('frame'), LINES, set('frame'), locked)],
      ],
    ]);
  }
  return {
    icon: 'sigma',
    colour: 'indigo',
    title: itemSaid(item),
    subtitle: `In ${linearOf(found.step.formula)}`,
    groups,
  };
}
