/* What a new OpenMath sheet starts with (etalii.adp spec 122): where a person adds one, a short derivation and a law
   on a canvas, to show what the designer is for; where the agent adds one, a sheet with no cards, which it fills
   itself. */
import { oms, type Om } from '../../../libraries/library-math/public';
import { readPopcorn } from '../format/popcorn';
import { sheetObjectsDocument } from '../format/sheet';

const object = (popcorn: string): Om => readPopcorn(popcorn).om!;
const EQ = oms('relation1', 'eq');

export const newExampleFile = (): string =>
  sheetObjectsDocument(
    [
      {
        card: { id: 'c1', x: 40, y: 40, label: 'Square of a sum', numbered: true },
        steps: [
          { id: 's1', om: object('($x + 1) ^ 2') },
          { id: 's2', om: object('($x + 1) * ($x + 1)'), relation: EQ, why: 'definition of the square' },
          { id: 's3', om: object('$x ^ 2 + 2 * $x + 1'), relation: EQ, why: 'distributing the product' },
        ],
      },
      {
        card: { id: 'c2', x: 40, y: 280, label: 'Commutativity of multiplication' },
        steps: [{ id: 's4', om: object('quant1.forall[$a, $b -> $a * $b = $b * $a]') }],
      },
    ],
    [],
  );

export const newEmptyFile = (): string => sheetObjectsDocument([], []);
