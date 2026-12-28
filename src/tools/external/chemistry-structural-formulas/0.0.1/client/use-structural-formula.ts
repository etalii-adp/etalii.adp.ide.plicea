/* What the canvas of a structural formula does: drawing atoms and bonds, choosing, moving and editing them. */
import type { DrawnStructuralFormula, FormulaShown } from './opened';
import { present } from '../../../../../core/platform/present';
import { ERASE } from './toolbox';
import { formulaOf } from '../format/chemistry';
import { useFormulaState } from './use-structural-formula/formula-state';
import { makeFormulaGestures } from './use-structural-formula/formula-gestures';
import { makeFormulaOperations } from './use-structural-formula/formula-operations';
import { atomOfKey, moleculeOfKey } from '../format/edit/parts';

/** What StructuralFormula shows and what its events do, worked out before it is drawn. */
export function useStructuralFormula({
  host,
  item,
  doc,
  picked,
  pick,
  locked,
  change,
  way,
  choose,
  together,
  groups,
}: FormulaShown): DrawnStructuralFormula {
  const formulaState = useFormulaState({ together, item, doc, way, locked, choose, picked, pick, change, host });
  const { read, moving, plane, selecting, held, shared, band } = formulaState;
  if (!doc || !read) {
    return { stop: 0 as const };
  }
  const formulaGestures = makeFormulaGestures(
    { locked, way, change, host, item, picked, pick, doc, together, read },
    formulaState,
  );
  const { chosen, drawn, press, whole, clicked, over } = formulaGestures;
  const { framed, keys, menu, pointed, away, looked, unfollow, boxOf } = makeFormulaOperations(
    { doc, locked, groups, choose, host, item, pick, together, read },
    formulaState,
    formulaGestures,
  );
  return {
    stop: 1 as const,
    drawn,
    empty: !read.structure.molecules.length,
    selecting,
    band,
    moving: !!moving,
    relating: chosen.what !== 'select',
    erasing: chosen.what === ERASE,
    framed,
    shared,
    others: shared?.others ?? [],
    held,
    plane,
    press,
    whole,
    clicked,
    over,
    keys,
    menu,
    pointed,
    away,
    looked,
    unfollow,
    boxOf,
    follow: (id: string | null) => together?.follow(id),
    summary:
      drawn.molecules.length === 1 ? formulaOf(present(drawn.molecules[0], 'drawn.molecules[0]').molecule) : undefined,
    atomOf: (key: string) => atomOfKey(read.structure, key),
    moleculeOf: (key: string) => moleculeOfKey(read.structure, key),
  };
}
