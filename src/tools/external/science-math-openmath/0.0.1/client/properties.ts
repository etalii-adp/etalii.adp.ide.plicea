/* What the Properties say of a part of a formula of an OpenMath sheet, selected while typing (etalii.adp spec 122, FR-024
   to FR-029): what it means: a symbol with its dictionary, role, arguments and description, a variable with a field to
   rename it in the step, a number, and for any term a field to make it a definition of its own. Every change is one step
   of Undo. */
import { type ItemPlace, changeBy } from '../../../../libraries/library-math/0.0.1/client/public';
import {
  type PropGroup,
  type PropRow,
  type PropSheet,
  type Sheets,
  typed,
} from '../../../../../core/client/common/tool/kit';
import type { OmtBox } from '../document';
import {
  CD,
  type Item,
  NAME,
  OM,
  type Sheet,
  meaningOf,
  pathOfKey,
  rowAt,
  stepOf,
} from '../../../../libraries/library-math/0.0.1/public';
import { madeDefinition, renamedVariable, termOfItems } from '../format/edit';
import { editedSheet, notationsNow } from './shared';
import { carriedIndex } from '../format/dictionaries';
import { popcornOf } from '../format/popcorn-of';
import { stepMeaning } from '../format/sheet';

/* what an item of a formula means, in words */
function itemSaid(item: Item): string {
  if (item.kind !== 'token') {
    return 'Term';
  }
  if (item.attributes[CD] && item.attributes[NAME]) {
    return `Symbol ${item.attributes[CD]}.${item.attributes[NAME]}`;
  }
  if (item.attributes[OM] === 'v' || item.tag === 'mi') {
    return `Variable ${item.text}`;
  }
  if (item.tag === 'mn') {
    return `Number ${item.text}`;
  }
  return `Sign ${item.text}`;
}

/* the sheet of one part of a formula: what it means, and the changes of meaning that can be made from it */
export function itemSheet(sheet: Sheet, part: ItemPlace, sheets: Sheets<OmtBox>): PropSheet | null {
  const found = stepOf(sheet, part.step);
  if (!found) {
    return null;
  }
  const notations = notationsNow();
  const item = rowAt(found.step.formula, pathOfKey(part.path))?.[part.at];
  if (!item || item.kind === 'raw') {
    return null;
  }
  const { locked } = sheets;
  const groups: PropGroup[] = [];
  const cd = item.kind === 'token' ? item.attributes[CD] : undefined;
  const name = item.kind === 'token' ? item.attributes[NAME] : undefined;
  const symbol = cd && name ? carriedIndex().symbol(cd, name) : undefined;
  if (symbol) {
    const arity = symbol.arity
      ? symbol.arity.max === undefined
        ? `${symbol.arity.min} or more`
        : symbol.arity.min === symbol.arity.max
          ? String(symbol.arity.min)
          : `${symbol.arity.min} to ${symbol.arity.max}`
      : '';
    groups.push([
      'Symbol',
      [
        ['Dictionary', symbol.cd],
        ['Name', symbol.name],
        ['Role', symbol.role],
        ...(arity ? ([['Arguments', arity]] as PropRow[]) : []),
        ['Meaning', symbol.description.replace(/\s+/g, ' ').trim()],
      ],
    ]);
  } else if (item.kind === 'token' && (item.attributes[OM] === 'v' || (item.tag === 'mi' && !cd))) {
    groups.push([
      'Variable',
      [
        [
          'Rename in step',
          typed(
            item.text,
            value =>
              void changeBy(
                { edited: editedSheet },
                sheets,
                now => renamedVariable(now, part.step, item.text, value.trim(), notations),
                part.step,
              ),
            locked,
          ),
        ],
      ],
    ]);
  }
  const path = termOfItems(found.step, [item], notations);
  const meaning = meaningOf([item], notations).om;
  groups.push([
    'Term',
    [
      ['Popcorn', popcornOf(meaning) ?? '–'],
      ...(path && path.length
        ? ([
            [
              'Define as',
              typed(
                '',
                value => {
                  const named = value.trim();
                  if (named) {
                    void changeBy(
                      { edited: editedSheet },
                      sheets,
                      now => madeDefinition(now, part.step, path.join('.'), named, notations).sheet,
                      part.step,
                    );
                  }
                },
                locked,
              ),
            ],
          ] as PropRow[])
        : []),
    ],
  ]);
  return {
    icon: 'sigma',
    colour: 'indigo',
    title: itemSaid(item),
    subtitle: `In ${popcornOf(stepMeaning(found.step, notations).om) ?? 'a step'}`,
    groups,
  };
}
