/* The molecules and atoms of a structural formula as Link and search list them (src/core/platform/service/items.ts):
   each by its id in the file, a molecule named by its title or its formula and an atom by its element and id, under
   its molecule. A molecule renamed elsewhere takes the new name as its title; an item given another id takes it here
   too, with the bonds that name an atom by it. An id of CML starts with a letter and holds letters, digits, _ and -.
   Nothing here reads a disk. */
import type { ItemsForm, LinkableItem } from '../../../../../../core/platform/service/items';
import { formulaOf } from '../../format/chemistry';
import { readCml } from '../../format/read-cml';
import type { Attribute } from '../../format/read';
import { structureOf } from '../../format/model';
import { applied, escaped, type Splice } from '../../format/write';
import { written } from '../../format/written';
import { present, nonEmpty } from '../../../../../../core/platform/present';

const ID = /^[A-Za-z][\w-]{0,63}$/;

export const items: ItemsForm<string> = {
  read: text => text,
  write: text => text,
  items(text) {
    const document = readCml(text);
    if (document.fault) {
      return [];
    }
    const found: LinkableItem[] = [];
    for (const molecule of structureOf(document).molecules) {
      const name = nonEmpty(molecule.title) ?? nonEmpty(formulaOf(molecule)) ?? molecule.id;
      found.push({
        key: molecule.id,
        ...(ID.test(molecule.id) ? { id: molecule.id } : {}),
        name,
        path: [],
        what: 'Molecule',
      });
      for (const atom of molecule.atoms) {
        found.push({
          key: atom.id,
          ...(ID.test(atom.id) ? { id: atom.id } : {}),
          name: `${atom.element} ${atom.id}`,
          path: [name],
          what: 'Atom',
        });
      }
    }
    return found;
  },
  update(text, update) {
    const document = readCml(text);
    if (document.fault) {
      return undefined;
    }
    const molecule = document.molecules.find(one => one.key === update.key);
    const owner = document.molecules.find(one => one.atoms.some(atom => atom.key === update.key));
    if (!molecule && !owner) {
      return undefined;
    }
    /* a new id is written in the place of the old one, and in the bonds that name the atom by it, so that nothing else
       of the file moves */
    const splices: Splice[] = [];
    const idOf = (attributes: readonly Attribute[]): Attribute | undefined => attributes.find(one => one.name === 'id');
    let now = text;
    if (molecule) {
      if (update.newId) {
        const id = idOf(molecule.attributes);
        if (!id) {
          return undefined;
        }
        splices.push({ ...id.valueSpan, text: escaped(update.newId) });
      }
      now = applied(text, splices);
      if (update.name !== undefined) {
        const read = readCml(now);
        const structure = structureOf(read);
        const there = present(
          structure.molecules.find(one => one.id === (update.newId ?? update.key)),
          'structure.molecules.find(one => one.id === (update.newId ...',
        );
        if (update.name) {
          there.title = update.name;
        } else {
          delete there.title;
        }
        now = written(read, structure);
      }
      return now;
    }
    if (!update.newId) {
      return undefined;
    }
    const atom = present(
      present(owner, 'owner').atoms.find(one => one.key === update.key),
      "present(owner, 'owner').atoms.find(one => one.key === upd...",
    );
    const id = idOf(atom.attributes);
    if (!id) {
      return undefined;
    }
    splices.push({ ...id.valueSpan, text: escaped(update.newId) });
    for (const bond of present(owner, 'owner').bonds) {
      if (bond.from !== atom.key && bond.to !== atom.key) {
        continue;
      }
      const refs = bond.attributes.find(one => one.name === 'atomRefs2');
      if (!refs) {
        return undefined;
      }
      const value = refs.value
        .split(/\s+/)
        .map(ref => (ref === atom.key ? present(update.newId, 'update.newId') : ref))
        .join(' ');
      splices.push({ ...refs.valueSpan, text: escaped(value) });
    }
    return applied(text, splices);
  },
  accepts: id => ID.test(id),
};
