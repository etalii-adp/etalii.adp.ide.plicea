/* What the Properties say of what is selected on a structural formula, and change there: of an atom its element, charge,
   isotope, hydrogens and radical, its place and what is wrong with it; of a bond its order and its wedge or hash, and
   which way round it is; of a molecule its title and what a chemist reads from it (molecular formula, molar mass, exact
   mass, rings, degree of unsaturation and its SMILES), and Clean Up, the hydrogens drawn or folded in, flipping and
   turning it; of several selected the same changes for all of them. */
import {
  type Choice,
  type Named,
  type PropGroup,
  type Sheets,
  idsOf,
  pickedOf,
} from '../../../../../core/client/portal/tool/kit';
import { SYMBOLS } from '../format/elements';
import type { CmlBox } from '../document';
import type { Structure } from '../format/model';
import { edited, saidOf } from '../format/shared';
import { cleanUp, flipParts, hideHydrogens, rotateParts, showHydrogens } from '../format/edit';
import { present } from '../../../../../core/platform/present';
import { partsOf } from '../format/edit/parts';

/* what a sheet leaves out of its groups */
export type Falsy = false | null | undefined | '' | 0;

export const ORDERS: readonly Choice[] = [
  ['1', 'Single'],
  ['2', 'Double'],
  ['3', 'Triple'],
  ['A', 'Aromatic'],
];
export const STEREOS: readonly Choice[] = [
  ['', 'None'],
  ['W', 'Wedge (towards the viewer)'],
  ['H', 'Hash (away from the viewer)'],
];
export const RADICALS: readonly Choice[] = [
  ['', 'None'],
  ['2', 'Radical (doublet)'],
  ['1', 'Carbene, singlet'],
  ['3', 'Carbene, triplet'],
];
export const ELEMENT_CHOICES: readonly Choice[] = SYMBOLS.map((symbol): Choice => [symbol, symbol]);

/** Changes a structural formula by an operation on its structure, as one step of Undo; what refuses it is said in the
    Problems. */
export function changeBy(
  sheets: Pick<Sheets<CmlBox>, 'host' | 'item' | 'change'>,
  operation: (structure: Structure, named: Named) => unknown,
  pick?: string,
): Promise<void> {
  let made: unknown;
  let kept = '';
  return sheets
    .change(
      (box, named) => {
        const done = edited(box.text, structure => operation(structure, named));
        made = done.made;
        kept = pickedOf(idsOf(pick ?? '').flatMap(key => named.at(key) ?? []));
        box.text = done.text;
      },
      () => (typeof made === 'string' ? made : kept),
    )
    .catch((error: unknown) => {
      sheets.host.problems.failed(sheets.item, saidOf(error));
    });
}

/* a number as the Properties show it */
export const fixed = (value: number, places = 2): string => value.toFixed(places);

/* the rows that change the shape of what is selected: Clean Up, the hydrogens, flipping and turning */
export function shapeGroups(
  keys: readonly string[],
  run: (operation: (structure: Structure, named: Named) => unknown, pick?: string) => void,
  locked: boolean,
): Array<PropGroup | Falsy> {
  const picked = keys.join(' ');
  return [
    !locked && [
      'Shape',
      [
        [
          '',
          {
            action: 'Clean up',
            icon: 'check',
            run: () => {
              run((now, named) => {
                for (const id of new Set(
                  named
                    .all(keys)
                    .map(key => partsOf(key)?.molecule)
                    .filter(Boolean),
                )) {
                  cleanUp(now, present(id, 'id'));
                }
              }, picked);
            },
          },
        ],
        [
          '',
          {
            action: 'Flip left to right',
            icon: 'relation',
            run: () => {
              run((now, named) => {
                flipParts(now, named.all(keys), true);
              }, picked);
            },
          },
        ],
        [
          '',
          {
            action: 'Flip top to bottom',
            icon: 'relation',
            run: () => {
              run((now, named) => {
                flipParts(now, named.all(keys), false);
              }, picked);
            },
          },
        ],
        [
          '',
          {
            action: 'Turn 30° left',
            icon: 'up',
            run: () => {
              run((now, named) => {
                rotateParts(now, named.all(keys), 30);
              }, picked);
            },
          },
        ],
        [
          '',
          {
            action: 'Turn 30° right',
            icon: 'up',
            run: () => {
              run((now, named) => {
                rotateParts(now, named.all(keys), -30);
              }, picked);
            },
          },
        ],
        [
          '',
          {
            action: 'Draw the hydrogens',
            icon: 'plus',
            run: () => {
              run((now, named) => void showHydrogens(now, named.all(keys)), picked);
            },
          },
        ],
        [
          '',
          {
            action: 'Fold in the hydrogens',
            icon: 'minus',
            run: () => {
              run((now, named) => {
                hideHydrogens(now, named.all(keys));
              }, picked);
            },
          },
        ],
      ],
    ],
  ];
}
