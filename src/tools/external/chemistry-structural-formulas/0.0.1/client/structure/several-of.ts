/* The properties that several chosen atoms and bonds share. */
import type { DeepReadonly, Named, PropGroup, Sheets } from '../../../../../../core/client/portal/tool/kit';
import type { CmlBox } from '../../document';
import { type Falsy, changeBy, shapeGroups } from '../properties';
import { readOf } from '../../format/shared';
import { atomsOfKeys } from '../../format/edit';
import { formulaOf } from '../../format/chemistry';
import { present } from '../../../../../../core/platform/present';
import type { Structure } from '../../format/model';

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
  const run = (operation: (structure: Structure, named: Named) => unknown, pick = elements.join(' ')): void =>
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
