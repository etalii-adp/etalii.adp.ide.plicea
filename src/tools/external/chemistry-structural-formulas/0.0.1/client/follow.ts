/* Where the molecules, atoms and bonds of a formula went when somebody else changed it: each is called by its id, and by
   its place where it has none, and is known again then by what the file says of it in its molecule. */
import { type FilePart, type Followed, type Named, followParts } from '../../../../../core/client/portal/tool/kit';
import type { CmlBox } from '../document';
import type { CmlAtom, CmlBond } from '../format/read';
import type { Target } from './operations';
import { readOf } from '../format/shared';
import { atomKey, bondKey, moleculeKey } from '../format/edit/parts';

export const followElements: Followed<CmlBox> = followParts<CmlBox>(({ text }) => {
  /* the compact form writes the atoms of a molecule in one tag, so each is what it holds */
  const saysOf = ({ line: _line, column: _column, key: _key, ...one }: CmlAtom | CmlBond): string =>
    one.span ? text.slice(one.span.start, one.span.end) : JSON.stringify(one);
  return readOf(text).document.molecules.flatMap(({ key, id, within, span, atoms, bonds }): FilePart[] => {
    const molecule = moleculeKey(key);
    const part = (element: string, one: CmlAtom | CmlBond): FilePart => ({
      element,
      within: molecule,
      /* an id says which atom it is only within its molecule */
      id: id && one.id ? element : undefined,
      says: saysOf(one),
    });
    return [
      {
        element: molecule,
        within: within && moleculeKey(within),
        id: id && molecule,
        says: text.slice(span.start, span.end),
      },
      ...atoms.map(atom => part(atomKey(key, atom.key), atom)),
      ...bonds.map(bond => part(bondKey(key, bond.key), bond)),
    ];
  });
});
/** The atom or the bond a way is used on, by what that is called now. */
export const targetNow = (target: Exclude<Target, { at: unknown }>, named: Named): typeof target =>
  'atom' in target ? { atom: named.one(target.atom) } : { bond: named.one(target.bond) };
