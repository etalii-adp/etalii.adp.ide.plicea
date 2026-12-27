/* What the Properties say of what is selected on an OpenMath sheet, and change there (etalii.adp spec 122, FR-024 to
   FR-029): of a card its label, whether it is numbered or a definition, its place and its frame; of a step its formula
   as Popcorn (typed there, it is read back into the formula), its relation to the step before, its reason and its
   OpenMath; of a part of a formula (selected while typing) what it means: a symbol with its dictionary, role, arguments
   and description, a variable with a field to rename it in the step, a number, and for any term a field to make it a
   definition of its own; of a frame its title, whether it is collapsed and its size. Every change is one step of Undo. */
import type { Om } from '../../../../libraries/library-math/0.0.1/public';
import {
  type Choice,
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
import { edited, madeDefinition, renamedVariable, termOfItems } from '../format/edit';
import { notationsNow, saidOf } from './shared';
import { readPopcorn } from '../format/popcorn';
import { carriedIndex } from '../format/dictionaries';
import { popcornOf } from '../format/popcorn-of';
import { stepMeaning } from '../format/sheet';

export type Falsy = false | null | undefined | '' | 0;

export const YES_NO: readonly Choice[] = [
  ['', 'No'],
  ['yes', 'Yes'],
];
/* the relations a step may have to the step before */
export const RELATIONS: readonly Choice[] = [
  ['', 'None (first step)'],
  ['relation1.eq', '= equals'],
  ['relation1.neq', '≠ not equal'],
  ['relation1.lt', '< less than'],
  ['relation1.leq', '≤ at most'],
  ['relation1.gt', '> greater than'],
  ['relation1.geq', '≥ at least'],
  ['relation1.approx', '≈ approximately'],
  ['logic1.implies', '⇒ implies'],
  ['logic1.equivalent', '⇔ is equivalent to'],
];

/** Changes a sheet by an operation, as one step of Undo; what refuses it is said in the Problems. */
export function changeBy(
  sheets: Pick<Sheets<OmtBox>, 'host' | 'item' | 'change'>,
  operation: (sheet: Sheet) => Sheet,
  pick?: string,
): Promise<void> {
  return sheets
    .change(box => {
      box.text = edited(box.text, sheet => ({ sheet: operation(sheet) }), notationsNow()).text;
    }, pick)
    .catch((error: unknown) => {
      sheets.host.problems.failed(sheets.item, saidOf(error));
    });
}

/* a formula of Popcorn typed in a field, or what is wrong with it */
export function popcornTyped(value: string): Om {
  const read = readPopcorn(value);
  if (read.fault) {
    throw new Error(
      `This is no Popcorn: ${read.fault.message}${read.fault.column ? ` (column ${read.fault.column})` : ''}`,
    );
  }
  return read.om;
}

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
export function itemSheet(
  sheet: Sheet,
  part: { step: string; path: string; at: number },
  sheets: Sheets<OmtBox>,
): PropSheet | null {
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
  const groups: Array<PropGroup | Falsy> = [];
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
