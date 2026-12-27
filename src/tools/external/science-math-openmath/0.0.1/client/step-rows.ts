/* What the Properties say of a step of an OpenMath sheet (etalii.adp spec 122, FR-024 to FR-029): its formula as Popcorn
   (typed there, it is read back into the formula), its relation to the step before, its reason and its OpenMath. */
import type { FormulaProperties } from '../../../../libraries/library-math/0.0.1/client/public';
import { type Om, type Step, omXml, oms, withFormula, withWhy } from '../../../../libraries/library-math/0.0.1/public';
import { type Choice, choice, typed } from '../../../../../core/client/common/tool/kit';
import { stepRow, withMeaning } from '../format/edit';
import { readPopcorn } from '../format/popcorn';
import { popcornOf } from '../format/popcorn-of';
import { stepMeaning } from '../format/sheet';
import { notationsNow } from './shared';

/* the relations a step may have to the step before */
const RELATIONS: readonly Choice[] = [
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

/* a formula of Popcorn typed in a field, or what is wrong with it */
function popcornTyped(value: string): Om {
  const read = readPopcorn(value);
  if (read.fault) {
    throw new Error(
      `This is no Popcorn: ${read.fault.message}${read.fault.column ? ` (column ${read.fault.column})` : ''}`,
    );
  }
  return read.om;
}

/** A step as Popcorn, or nothing where its formula has none. */
export const popcornOfStep = (step: Step): string | undefined => popcornOf(stepMeaning(step, notationsNow()).om);

/** The rows of a step. */
export const stepRows: FormulaProperties['rows'] = (step, run, locked) => {
  const notations = notationsNow();
  const { om, relation: named } = stepMeaning(step, notations);
  const relation = named ? `${named.cd}.${named.name}` : '';
  const relations = RELATIONS.some(([value]) => value === relation)
    ? RELATIONS
    : [...RELATIONS, [relation, relation] as const];
  return [
    [
      'Popcorn',
      typed(
        popcornOf(om) ?? '',
        value => {
          run(now => withMeaning(now, step.id, () => popcornTyped(value), notations));
        },
        locked,
        true,
      ),
    ],
    [
      'Relation',
      choice(
        relation,
        relations,
        value => {
          const [cd, name] = value.split('.');
          run(now => withFormula(now, step.id, stepRow(om, cd && name ? oms(cd, name) : undefined, notations)));
        },
        locked,
      ),
    ],
    [
      'Why',
      typed(
        step.why ?? '',
        value => {
          run(now => withWhy(now, step.id, value));
        },
        locked,
        true,
      ),
    ],
    ['OpenMath', omXml(om)],
  ];
};
