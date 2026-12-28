/* The properties of what is chosen in a formula: a molecule, an atom or a bond. */
import {
  type Choice,
  type DeepReadonly,
  type Named,
  type PropSheet,
  type Sheets,
  choice,
  numbered,
  removes,
  sought,
  typed,
} from '../../../../../../core/client/portal/tool/kit';
import type { CmlBox } from '../../document';
import { readOf } from '../../format/shared';
import { hideHydrogens, removeParts, setCharge, setElement, setStereo, showHydrogens } from '../../format/edit';
import { type Structure, bondsOf } from '../../format/model';
import { ELEMENT_CHOICES, ORDERS, RADICALS, STEREOS, changeBy, fixed, shapeGroups } from '../properties';
import {
  exactMassOf,
  formulaOf,
  implicitHydrogens,
  molarMassOf,
  ringCountOf,
  unsaturationOf,
} from '../../format/chemistry';
import type { BondOrder } from '../../format/read';
import { smilesOf } from '../../format/smiles';
import { atomOfKey, bondOfKey, moleculeOfKey, partsOf } from '../../format/edit/parts';

/** The sheet of an atom, a bond or a molecule, by its key; none for anything else. */
export function sheetOf(doc: DeepReadonly<CmlBox>, element: string, sheets: Sheets<CmlBox>): PropSheet | null {
  const { structure } = readOf(doc.text);
  const { locked } = sheets;
  const parts = partsOf(element);
  if (!parts) {
    return null;
  }
  const run = (operation: (structure: Structure, named: Named) => unknown, pick = element): void =>
    void changeBy(sheets, operation, pick);
  if (parts.what === 'atom') {
    const found = atomOfKey(structure, element);
    if (!found) {
      return null;
    }
    const { molecule, atom } = found;
    const onAtom = (does: (atom: NonNullable<ReturnType<typeof atomOfKey>>['atom'], structure: Structure) => void) => {
      run((now, named) => {
        const there = atomOfKey(now, named.one(element));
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
                  run((now, named) => showHydrogens(now, [named.one(element)]).join(' ') || named.one(element));
                },
              },
            ],
            [
              '',
              {
                action: 'Fold in its hydrogens',
                icon: 'minus',
                run: () => {
                  run((now, named) => {
                    hideHydrogens(now, [named.one(element)]);
                  });
                },
              },
            ],
            [
              '',
              {
                action: 'Remove atom',
                icon: 'x',
                run: () => {
                  run((now, named) => {
                    removeParts(now, [named.one(element)]);
                  }, '');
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
      run((now, named) => {
        const there = bondOfKey(now, named.one(element));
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
                  run((now, named) => {
                    removeParts(now, [named.one(element)]);
                  }, '');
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
                run((now, named) => {
                  const there = moleculeOfKey(now, named.one(element));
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
          run((now, named) => {
            removeParts(now, [named.one(element)]);
          }, '');
        },
        locked,
      ),
    ],
  };
}
