/* The paper a book is engraved on (etalii.adp spec 120, FR-018, research R4): its size, its margins and the size of its
   staff, from the file's \paper and #(set-global-staff-size) where they say them, else LilyPond's own defaults. Every
   length the engraver works with is in staff spaces; this turns millimetres into them. */
import type { Paper } from '../../format/types';
import { present } from '../../../../../../core/platform/present';

/* the sizes LilyPond knows by name, in millimetres */
const SIZES: Record<string, readonly [number, number]> = {
  a3: [297, 420],
  a4: [210, 297],
  a5: [148, 210],
  a6: [105, 148],
  b4: [250, 353],
  b5: [176, 250],
  letter: [215.9, 279.4],
  legal: [215.9, 355.6],
  tabloid: [279.4, 431.8],
  '9x12': [228.6, 304.8],
  ledger: [431.8, 279.4],
};

export interface Sheet {
  /* the size of a page and its margins, in staff spaces */
  readonly width: number;
  readonly height: number;
  readonly top: number;
  readonly bottom: number;
  readonly left: number;
  readonly right: number;
  /* how far the first system of a score is set in, where it has no names to set in for */
  readonly indent: number;
  /* a millimetre in staff spaces, and the staff size in points */
  readonly perMillimetre: number;
  readonly staffSize: number;
  /* whether the last system of a score is left as long as it is, rather than drawn across the page */
  readonly raggedLast: boolean;
  /* whether the systems of a page stay at their distances rather than filling it down to its last line */
  readonly raggedBottom: boolean;
}

/* a length of \paper as LilyPond writes one: 15\mm, 1\cm, 0.5\in, 12\pt */
const millimetres = (value: string | undefined): number | undefined => {
  if (!value) {
    return undefined;
  }
  const found = /^\s*(-?\d+(?:\.\d+)?)\s*\\?(mm|cm|in|pt)?\b/.exec(value);
  if (!found) {
    return undefined;
  }
  const number = Number(found[1]);
  return found[2] === 'cm'
    ? number * 10
    : found[2] === 'in'
      ? number * 25.4
      : found[2] === 'pt'
        ? (number * 25.4) / 72.27
        : number;
};
const yes = (value: string | undefined): boolean | undefined =>
  value === undefined ? undefined : /#t|##t/.test(value) ? true : /#f|##f/.test(value) ? false : undefined;

/* The sheet music is engraved on: the size of the paper, its margins, and the size of a staff. */
export function sheetOf(paper: Paper): Sheet {
  const size = SIZES[(paper.size ?? 'a4').toLowerCase().replace(/\s+/g, '')] ?? present(SIZES.a4, 'SIZES.a4');
  const [paperWidth, paperHeight] = paper.landscape ? [size[1], size[0]] : size;
  const staffSize = paper.staffSize ?? 20;
  /* a staff space is a quarter of the staff's height, which is the staff size in points */
  const space = ((staffSize / 4) * 25.4) / 72.27;
  const perMillimetre = 1 / space;
  const values = paper.values;
  const width = millimetres(values['paper-width']) ?? paperWidth;
  const height = millimetres(values['paper-height']) ?? paperHeight;
  const lineWidth = millimetres(values['line-width']);
  const left = millimetres(values['left-margin']) ?? (lineWidth ? (width - lineWidth) / 2 : 15);
  const right = millimetres(values['right-margin']) ?? (lineWidth ? width - lineWidth - left : 15);
  return {
    width: width * perMillimetre,
    height: height * perMillimetre,
    top: (millimetres(values['top-margin']) ?? 10) * perMillimetre,
    bottom: (millimetres(values['bottom-margin']) ?? 10) * perMillimetre,
    left: left * perMillimetre,
    right: right * perMillimetre,
    indent: (millimetres(values.indent) ?? 15) * perMillimetre,
    perMillimetre,
    staffSize,
    raggedLast: yes(values['ragged-last']) ?? false,
    raggedBottom: yes(values['ragged-bottom']) ?? false,
  };
}
