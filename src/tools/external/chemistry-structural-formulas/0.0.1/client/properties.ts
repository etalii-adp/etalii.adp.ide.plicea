/* What the Properties say of what is selected on a structural formula, and change there: of an atom its element, charge,
   isotope, hydrogens and radical, its place and what is wrong with it; of a bond its order and its wedge or hash, and
   which way round it is; of a molecule its title and what a chemist reads from it (molecular formula, molar mass, exact
   mass, rings, degree of unsaturation and its SMILES), and Clean Up, the hydrogens drawn or folded in, flipping and
   turning it; of several selected the same changes for all of them. */
import {
  choice,
  numbered,
  removes,
  sought,
  typed,
  type Choice,
  type DeepReadonly,
  type PropGroup,
  type PropSheet,
  type Sheets,
} from '../../../../../core/client/common/tool/kit';
/* what a sheet leaves out of its groups */
type Falsy = false | null | undefined | '' | 0;
import type { CmlBox } from '../document';
import {
  atomOfKey,
  atomsOfKeys,
  bondOfKey,
  cleanUp,
  flipParts,
  hideHydrogens,
  moleculeOfKey,
  partsOf,
  removeParts,
  rotateParts,
  setCharge,
  setElement,
  setStereo,
  showHydrogens,
} from '../format/edit';
import {
  exactMassOf,
  formulaOf,
  implicitHydrogens,
  molarMassOf,
  ringCountOf,
  unsaturationOf,
} from '../format/chemistry';
import { SYMBOLS } from '../format/elements';
import { smilesOf } from '../format/smiles';
import { bondsOf, type Structure } from '../format/model';
import type { BondOrder } from '../format/read';
import { edited, readOf, saidOf } from './shared';
import { present } from '../../../../../core/platform/present';

const ORDERS: readonly Choice[] = [
  ['1', 'Single'],
  ['2', 'Double'],
  ['3', 'Triple'],
  ['A', 'Aromatic'],
];
const STEREOS: readonly Choice[] = [
  ['', 'None'],
  ['W', 'Wedge (towards the viewer)'],
  ['H', 'Hash (away from the viewer)'],
];
const RADICALS: readonly Choice[] = [
  ['', 'None'],
  ['2', 'Radical (doublet)'],
  ['1', 'Carbene, singlet'],
  ['3', 'Carbene, triplet'],
];
const ELEMENT_CHOICES: readonly Choice[] = SYMBOLS.map((symbol): Choice => [symbol, symbol]);

/** Changes a structural formula by an operation on its structure, as one step of Undo; what refuses it is said in the
    Problems. */
export function changeBy(
  sheets: Pick<Sheets<CmlBox>, 'host' | 'item' | 'change'>,
  operation: (structure: Structure) => string | null | void,
  pick?: string,
): Promise<void> {
  let made: string | null | void = null;
  return sheets
    .change(
      box => {
        const done = edited(box.text, operation);
        made = done.made;
        box.text = done.text;
      },
      () => (typeof made === 'string' ? made : (pick ?? '')),
    )
    .catch((error: unknown) => {
      sheets.host.problems.failed(sheets.item, saidOf(error));
    });
}

/* a number as the Properties show it */
const fixed = (value: number, places = 2): string => value.toFixed(places);

/** The sheet of an atom, a bond or a molecule, by its key; none for anything else. */
export function sheetOf(doc: DeepReadonly<CmlBox>, element: string, sheets: Sheets<CmlBox>): PropSheet | null {
  const { structure } = readOf(doc.text);
  const { locked } = sheets;
  const parts = partsOf(element);
  if (!parts) {
    return null;
  }
  const run = (operation: (structure: Structure) => string | null | void, pick = element): void =>
    void changeBy(sheets, operation, pick);
  if (parts.what === 'atom') {
    const found = atomOfKey(structure, element);
    if (!found) {
      return null;
    }
    const { molecule, atom } = found;
    const onAtom = (does: (atom: NonNullable<ReturnType<typeof atomOfKey>>['atom'], structure: Structure) => void) => {
      run(now => {
        const there = atomOfKey(now, element);
        if (!there) {
          throw new Error('The atom is no longer there.');
        }
        does(there.atom, now);
      });
    };
    const hydrogens = implicitHydrogens(molecule, atom);
    return {
      icon: 'molecule',
      colour: 'teal',
      title: `${atom.element} ${atom.id}`,
      subtitle: `Atom of ${molecule.title ?? molecule.id}`,
      groups: [
        [
          'Atom',
          [
            [
              'Element',
              sought(
                atom.element,
                ELEMENT_CHOICES,
                value => {
                  onAtom(one => {
                    setElement(one, value);
                  });
                },
                locked,
                'Search elements',
              ),
            ],
            [
              'Charge',
              numbered(
                String(atom.charge ?? 0),
                value => {
                  onAtom(one => {
                    setCharge(one, Number(value) || 0);
                  });
                },
                locked,
                {
                  min: -8,
                  max: 8,
                  step: 1,
                },
              ),
            ],
            [
              'Isotope',
              numbered(
                atom.isotope ? String(atom.isotope) : '',
                value => {
                  onAtom(one => {
                    const mass = Number(value);
                    if (!value || !mass) {
                      delete one.isotope;
                    } else if (!Number.isInteger(mass) || mass < 1 || mass > 300) {
                      throw new Error('An isotope is its mass number, a whole number from 1 to 300.');
                    } else {
                      one.isotope = mass;
                    }
                  });
                },
                locked,
                { min: 1, max: 300, step: 1, hint: 'Natural abundance' },
              ),
            ],
            [
              'Hydrogens',
              choice(
                atom.hydrogens === undefined ? '' : String(atom.hydrogens),
                [
                  ['', `From its valence (${atom.hydrogens === undefined ? hydrogens : 'counted'})`],
                  ...[0, 1, 2, 3, 4].map((count): Choice => [String(count), String(count)]),
                ],
                value => {
                  onAtom(one => {
                    if (value === '') {
                      delete one.hydrogens;
                    } else {
                      one.hydrogens = Number(value);
                    }
                  });
                },
                locked,
              ),
            ],
            [
              'Radical',
              choice(
                atom.radical ? String(atom.radical) : '',
                RADICALS,
                value => {
                  onAtom(one => {
                    if (value) {
                      one.radical = Number(value);
                    } else {
                      delete one.radical;
                    }
                  });
                },
                locked,
              ),
            ],
            ['Bonds', String(bondsOf(molecule, atom.id).length)],
            ['Hydrogens carried', String(hydrogens)],
          ],
        ],
        [
          'Place',
          [
            [
              'X (Å)',
              numbered(
                fixed(atom.x, 3),
                value => {
                  onAtom(one => void (one.x = Number(value) || 0));
                },
                locked,
                {
                  step: 0.1,
                },
              ),
            ],
            [
              'Y (Å)',
              numbered(
                fixed(atom.y, 3),
                value => {
                  onAtom(one => void (one.y = Number(value) || 0));
                },
                locked,
                {
                  step: 0.1,
                },
              ),
            ],
            ['Id', atom.id],
            ['In', sheets.item.name],
          ],
        ],
        !locked && [
          'Change',
          [
            [
              '',
              {
                action: 'Draw its hydrogens',
                icon: 'plus',
                run: () => {
                  run(now => showHydrogens(now, [element]).join(' ') || element);
                },
              },
            ],
            [
              '',
              {
                action: 'Fold in its hydrogens',
                icon: 'minus',
                run: () => {
                  run(now => void hideHydrogens(now, [element]));
                },
              },
            ],
            [
              '',
              {
                action: 'Remove atom',
                icon: 'x',
                run: () => {
                  run(now => void removeParts(now, [element]), '');
                },
              },
            ],
          ],
        ],
      ],
    };
  }
  if (parts.what === 'bond') {
    const found = bondOfKey(structure, element);
    if (!found) {
      return null;
    }
    const { molecule, bond } = found;
    const onBond = (does: (bond: NonNullable<ReturnType<typeof bondOfKey>>['bond']) => void) => {
      run(now => {
        const there = bondOfKey(now, element);
        if (!there) {
          throw new Error('The bond is no longer there.');
        }
        does(there.bond);
      });
    };
    const from = molecule.atoms.find(atom => atom.id === bond.from);
    const to = molecule.atoms.find(atom => atom.id === bond.to);
    const length = from && to ? Math.hypot(from.x - to.x, from.y - to.y) : 0;
    return {
      icon: 'molecule',
      colour: 'teal',
      title: `${from?.element ?? '?'}–${to?.element ?? '?'} bond`,
      subtitle: `Bond of ${molecule.title ?? molecule.id}`,
      groups: [
        [
          'Bond',
          [
            [
              'Order',
              choice(
                String(bond.order),
                ORDERS,
                value => {
                  onBond(one => {
                    one.order = (value === 'A' ? 'A' : Number(value)) as BondOrder;
                    if (one.order !== 1) {
                      delete one.stereo;
                    }
                  });
                },
                locked,
              ),
            ],
            [
              'Stereo',
              choice(
                bond.stereo ?? '',
                STEREOS,
                value => {
                  onBond(one => {
                    setStereo(one, value || undefined);
                  });
                },
                locked,
              ),
            ],
            ['From', `${from?.element ?? '?'} ${bond.from}`],
            ['To', `${to?.element ?? '?'} ${bond.to}`],
            ['Length (Å)', fixed(length, 3)],
            ['Id', bond.id],
            ['In', sheets.item.name],
          ],
        ],
        !locked && [
          'Change',
          [
            [
              '',
              {
                action: 'Turn round',
                icon: 'relation',
                run: () => {
                  onBond(one => void ([one.from, one.to] = [one.to, one.from]));
                },
              },
            ],
            [
              '',
              {
                action: 'Remove bond',
                icon: 'x',
                run: () => {
                  run(now => void removeParts(now, [element]), '');
                },
              },
            ],
          ],
        ],
      ],
    };
  }
  const molecule = moleculeOfKey(structure, element);
  if (!molecule) {
    return null;
  }
  return {
    icon: 'molecule',
    colour: 'teal',
    title: molecule.title ?? formulaOf(molecule),
    subtitle: 'Molecule',
    groups: [
      [
        'Molecule',
        [
          [
            'Title',
            typed(
              molecule.title ?? '',
              value => {
                run(now => {
                  const there = moleculeOfKey(now, element);
                  if (!there) {
                    throw new Error('The molecule is no longer there.');
                  }
                  if (value.trim()) {
                    there.title = value.trim();
                  } else {
                    delete there.title;
                  }
                });
              },
              locked,
            ),
          ],
          ['Formula', formulaOf(molecule)],
          ['Molar mass', `${fixed(molarMassOf(molecule))} g/mol`],
          ['Exact mass', `${fixed(exactMassOf(molecule), 4)} u`],
          ['Atoms', String(molecule.atoms.length)],
          ['Bonds', String(molecule.bonds.length)],
          ['Rings', String(ringCountOf(molecule))],
          ['Degree of unsaturation', String(unsaturationOf(molecule))],
          ['SMILES', smilesOf(molecule)],
          ['Id', molecule.id],
          ['In', sheets.item.name],
        ],
      ],
      ...shapeGroups([element], run, locked),
      removes(
        'molecule',
        () => {
          run(now => void removeParts(now, [element]), '');
        },
        locked,
      ),
    ],
  };
}

/* the rows that change the shape of what is selected: Clean Up, the hydrogens, flipping and turning */
function shapeGroups(
  keys: readonly string[],
  run: (operation: (structure: Structure) => string | null | void, pick?: string) => void,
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
              run(now => {
                for (const id of new Set(keys.map(key => partsOf(key)?.molecule).filter(Boolean))) {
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
              run(now => void flipParts(now, keys, true), picked);
            },
          },
        ],
        [
          '',
          {
            action: 'Flip top to bottom',
            icon: 'relation',
            run: () => {
              run(now => void flipParts(now, keys, false), picked);
            },
          },
        ],
        [
          '',
          {
            action: 'Turn 30° left',
            icon: 'up',
            run: () => {
              run(now => void rotateParts(now, keys, 30), picked);
            },
          },
        ],
        [
          '',
          {
            action: 'Turn 30° right',
            icon: 'up',
            run: () => {
              run(now => void rotateParts(now, keys, -30), picked);
            },
          },
        ],
        [
          '',
          {
            action: 'Draw the hydrogens',
            icon: 'plus',
            run: () => {
              run(now => void showHydrogens(now, keys), picked);
            },
          },
        ],
        [
          '',
          {
            action: 'Fold in the hydrogens',
            icon: 'minus',
            run: () => {
              run(now => void hideHydrogens(now, keys), picked);
            },
          },
        ],
      ],
    ],
  ];
}

/** What the Properties show for several selected at once: how many atoms they are, and the changes of their shape. */
export function severalOf(
  doc: DeepReadonly<CmlBox>,
  elements: readonly string[],
  sheets: Sheets<CmlBox>,
): ReadonlyArray<PropGroup | Falsy> {
  const { structure } = readOf(doc.text);
  const atoms = atomsOfKeys(structure, elements);
  const byMolecule = new Map<string, typeof atoms>();
  for (const one of atoms) {
    byMolecule.set(one.molecule.id, [...(byMolecule.get(one.molecule.id) ?? []), one]);
  }
  const formula = [...byMolecule.values()]
    .map(list =>
      formulaOf(
        present(list[0], 'list[0]').molecule,
        list.map(one => one.atom),
      ),
    )
    .join(' + ');
  const run = (operation: (structure: Structure) => string | null | void, pick = elements.join(' ')): void =>
    void changeBy(sheets, operation, pick);
  return [
    [
      'Selected',
      [
        ['Atoms', String(atoms.length)],
        ['Formula', formula || '–'],
      ],
    ],
    ...shapeGroups(elements, run, sheets.locked),
  ];
}
