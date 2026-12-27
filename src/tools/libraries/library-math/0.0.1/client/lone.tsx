/* A lone formula drawn where another tool shows one (etalii.adp spec 121, FR-066a), as a Markdown cell of a notebook
   shows $…$ and $$…$$: from its LaTeX, read as far as the math tools read linear text (linear.ts), or from
   its MathML. Nothing in it can be edited. What cannot be read is shown as it was written, in red. */
import { h, type VNode } from 'preact';
import { rowOfNodes, type Row } from '../items-of';
import { formulaOfLinear } from '../formula-of-linear';
import { readXml } from '../xml';
import { el, Formula } from './formula.tsx';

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

export interface LoneFormulaProps {
  readonly latex?: string;
  readonly mathml?: string;
  /* drawn as a block of its own ($$…$$), else in the line of the text around it */
  readonly display?: boolean;
}
/** A formula from LaTeX or MathML, drawn and not editable. */
export const LoneFormula = ({ latex, mathml, display }: LoneFormulaProps): VNode => {
  const row = latex !== undefined ? loneRow({ latex }) : mathml !== undefined ? loneRow({ mathml }) : undefined;
  if (!row) {
    return el('code', { class: 'mm-bad' }, latex ?? mathml ?? '');
  }
  return h(Formula, { row, display, class: 'mm-lone' }) as VNode;
};
