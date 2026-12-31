/* The Greek letters, relations and operators a formula can be typed with. */
import type { Item } from './items-of';

/* what a command makes: a sign (an operator or an identifier), a function's name, a structure with empty slots
   (the slot the caret goes to first), or an item a tool makes itself */
export type Made =
  | { readonly kind: 'sign'; readonly tag: 'mi' | 'mo' | 'mn'; readonly text: string }
  | { readonly kind: 'function'; readonly text: string }
  | { readonly kind: 'structure'; readonly item: () => Item; readonly slot: number }
  | { readonly kind: 'text' };
export interface Command {
  /* its name, typed after \ */
  readonly name: string;
  readonly made: Made;
  /* what it is, for the list of completions */
  readonly title: string;
  /* a group of the Toolbox's palettes */
  readonly group?: string;
  /* what its entry shows */
  readonly shows?: string;
}

export const sign = (name: string, text: string, title: string, group: string, tag: 'mi' | 'mo' = 'mo'): Command => ({
  name,
  made: { kind: 'sign', tag, text },
  title,
  group,
  shows: text,
});
export const structure = (name: string, title: string, item: () => Item, slot = 0, shows?: string): Command => ({
  name,
  made: { kind: 'structure', item, slot },
  title,
  group: 'Structures',
  ...(shows ? { shows } : {}),
});

export const GREEK: ReadonlyArray<readonly [string, string]> = [
  ['alpha', 'α'],
  ['beta', 'β'],
  ['gamma', 'γ'],
  ['delta', 'δ'],
  ['epsilon', 'ε'],
  ['varepsilon', 'ϵ'],
  ['zeta', 'ζ'],
  ['eta', 'η'],
  ['theta', 'θ'],
  ['vartheta', 'ϑ'],
  ['iota', 'ι'],
  ['kappa', 'κ'],
  ['lambda', 'λ'],
  ['mu', 'μ'],
  ['nu', 'ν'],
  ['xi', 'ξ'],
  ['pi', 'π'],
  ['rho', 'ρ'],
  ['sigma', 'σ'],
  ['tau', 'τ'],
  ['upsilon', 'υ'],
  ['phi', 'φ'],
  ['varphi', 'ϕ'],
  ['chi', 'χ'],
  ['psi', 'ψ'],
  ['omega', 'ω'],
  ['Gamma', 'Γ'],
  ['Delta', 'Δ'],
  ['Theta', 'Θ'],
  ['Lambda', 'Λ'],
  ['Xi', 'Ξ'],
  ['Pi', 'Π'],
  ['Sigma', 'Σ'],
  ['Phi', 'Φ'],
  ['Psi', 'Ψ'],
  ['Omega', 'Ω'],
];

export const RELATIONS: ReadonlyArray<readonly [string, string, string]> = [
  ['leq', '≤', 'less than or equal to'],
  ['le', '≤', 'less than or equal to'],
  ['geq', '≥', 'greater than or equal to'],
  ['ge', '≥', 'greater than or equal to'],
  ['neq', '≠', 'not equal to'],
  ['ne', '≠', 'not equal to'],
  ['approx', '≈', 'approximately equal to'],
  ['equiv', '≡', 'identical to'],
  ['cong', '≅', 'congruent to'],
  ['sim', '∼', 'similar to'],
  ['simeq', '≃', 'asymptotically equal to'],
  ['propto', '∝', 'proportional to'],
  ['ll', '≪', 'much less than'],
  ['gg', '≫', 'much greater than'],
  ['coloneqq', '≔', 'defined as'],
  ['in', '∈', 'element of'],
  ['notin', '∉', 'not an element of'],
  ['ni', '∋', 'contains as member'],
  ['subset', '⊂', 'subset of'],
  ['subseteq', '⊆', 'subset of or equal to'],
  ['supset', '⊃', 'superset of'],
  ['supseteq', '⊇', 'superset of or equal to'],
  ['perp', '⊥', 'perpendicular to'],
  ['parallel', '∥', 'parallel to'],
  ['mid', '∣', 'divides'],
];
export const OPERATORS: ReadonlyArray<readonly [string, string, string]> = [
  ['pm', '±', 'plus or minus'],
  ['mp', '∓', 'minus or plus'],
  ['times', '×', 'times'],
  ['cdot', '⋅', 'dot'],
  ['div', '÷', 'divided by'],
  ['ast', '∗', 'asterisk'],
  ['star', '⋆', 'star'],
  ['circ', '∘', 'composed with'],
  ['bullet', '∙', 'bullet'],
  ['oplus', '⊕', 'direct sum'],
  ['otimes', '⊗', 'tensor product'],
  ['cup', '∪', 'union'],
  ['cap', '∩', 'intersection'],
  ['setminus', '∖', 'set minus'],
  ['wedge', '∧', 'and'],
  ['land', '∧', 'and'],
  ['vee', '∨', 'or'],
  ['lor', '∨', 'or'],
  ['neg', '¬', 'not'],
  ['lnot', '¬', 'not'],
  ['nabla', '∇', 'nabla'],
  ['partial', '∂', 'partial'],
  ['prime', '′', 'prime'],
  ['ldots', '…', 'dots'],
  ['cdots', '⋯', 'centered dots'],
  ['vdots', '⋮', 'vertical dots'],
  ['ddots', '⋱', 'diagonal dots'],
  ['angle', '∠', 'angle'],
  ['triangle', '△', 'triangle'],
  ['degree', '°', 'degree'],
];
