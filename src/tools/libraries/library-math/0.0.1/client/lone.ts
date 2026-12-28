/* The row of a formula that stands by itself, read from LaTeX or from MathML. */
import { type Row, rowOfNodes } from '../items-of';
import { formulaOfLinear } from '../notation/formula-of-linear';
import { readXml } from '../xml';

/** The row of a lone formula from its LaTeX or its MathML; undefined where it cannot be read. */
export function loneRow(source: { readonly latex: string } | { readonly mathml: string }): Row | undefined {
  try {
    if ('latex' in source) {
      return formulaOfLinear(source.latex);
    }
    const read = readXml(source.mathml.trim());
    if (!read.root) {
      return undefined;
    }
    return rowOfNodes(read.root.local === 'math' ? read.root.children : [read.root], read.text);
  } catch {
    return undefined;
  }
}
