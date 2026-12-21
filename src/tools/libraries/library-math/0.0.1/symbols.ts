/* What the keyboard knows by name (etalii.adp spec 121, FR-015, FR-016, FR-035): the commands typed after \ and
   completed as they are typed, the words that build up without it, the pairs of signs that turn into one, the look-alikes
   Tab cycles through, and the palettes of the Toolbox. A tool may add commands of its own (the OpenMath designer offers
   the symbols of its content dictionaries): a Command says what it makes, and keys.ts makes it. */
import { emptyBox, emptyTable, token, type Item, type Shape } from './formula';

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

const sign = (name: string, text: string, title: string, group: string, tag: 'mi' | 'mo' = 'mo'): Command => ({
  name,
  made: { kind: 'sign', tag, text },
  title,
  group,
  shows: text,
});
const structure = (name: string, title: string, item: () => Item, slot = 0, shows?: string): Command => ({
  name,
  made: { kind: 'structure', item, slot },
  title,
  group: 'Structures',
  ...(shows ? { shows } : {}),
});

const GREEK: ReadonlyArray<readonly [string, string]> = [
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

const RELATIONS: ReadonlyArray<readonly [string, string, string]> = [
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
const OPERATORS: ReadonlyArray<readonly [string, string, string]> = [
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
  ['cdots', '⋯', 'centred dots'],
  ['vdots', '⋮', 'vertical dots'],
  ['ddots', '⋱', 'diagonal dots'],
  ['angle', '∠', 'angle'],
  ['triangle', '△', 'triangle'],
  ['degree', '°', 'degree'],
];
const ARROWS: ReadonlyArray<readonly [string, string, string]> = [
  ['to', '→', 'to'],
  ['rightarrow', '→', 'right arrow'],
  ['leftarrow', '←', 'left arrow'],
  ['leftrightarrow', '↔', 'left and right arrow'],
  ['mapsto', '↦', 'maps to'],
  ['Rightarrow', '⇒', 'implies'],
  ['implies', '⟹', 'implies'],
  ['Leftarrow', '⇐', 'is implied by'],
  ['Leftrightarrow', '⇔', 'if and only if'],
  ['iff', '⟺', 'if and only if'],
  ['uparrow', '↑', 'up arrow'],
  ['downarrow', '↓', 'down arrow'],
  ['longrightarrow', '⟶', 'long right arrow'],
  ['rightleftharpoons', '⇌', 'equilibrium'],
];
const LETTERLIKE: ReadonlyArray<readonly [string, string, string]> = [
  ['infty', '∞', 'infinity'],
  ['emptyset', '∅', 'empty set'],
  ['forall', '∀', 'for all'],
  ['exists', '∃', 'there exists'],
  ['nexists', '∄', 'there does not exist'],
  ['hbar', 'ℏ', 'reduced Planck constant'],
  ['ell', 'ℓ', 'script l'],
  ['aleph', 'ℵ', 'aleph'],
  ['Re', 'ℜ', 'real part'],
  ['Im', 'ℑ', 'imaginary part'],
  ['reals', 'ℝ', 'the real numbers'],
  ['R', 'ℝ', 'the real numbers'],
  ['naturals', 'ℕ', 'the natural numbers'],
  ['N', 'ℕ', 'the natural numbers'],
  ['integers', 'ℤ', 'the integers'],
  ['Z', 'ℤ', 'the integers'],
  ['rationals', 'ℚ', 'the rational numbers'],
  ['Q', 'ℚ', 'the rational numbers'],
  ['complexes', 'ℂ', 'the complex numbers'],
  ['C', 'ℂ', 'the complex numbers'],
];

/* the large operators, drawn with their limits under and over them, or as scripts for an integral */
const LARGE: ReadonlyArray<readonly [string, string, string, 'underover' | 'subsup']> = [
  ['sum', '∑', 'sum', 'underover'],
  ['prod', '∏', 'product', 'underover'],
  ['coprod', '∐', 'coproduct', 'underover'],
  ['bigcup', '⋃', 'union of', 'underover'],
  ['bigcap', '⋂', 'intersection of', 'underover'],
  ['int', '∫', 'integral', 'subsup'],
  ['iint', '∬', 'double integral', 'subsup'],
  ['iiint', '∭', 'triple integral', 'subsup'],
  ['oint', '∮', 'contour integral', 'subsup'],
];
const large = (text: string, shape: 'underover' | 'subsup'): Item =>
  ({
    ...emptyBox(shape),
    slots: [[token('mo', text, shape === 'underover' ? { movablelimits: 'false' } : {})], [], []],
  }) as Item;

/** The names of functions, written upright with the application after them. */
export const FUNCTIONS = [
  'sin',
  'cos',
  'tan',
  'cot',
  'sec',
  'csc',
  'arcsin',
  'arccos',
  'arctan',
  'sinh',
  'cosh',
  'tanh',
  'coth',
  'log',
  'ln',
  'lg',
  'exp',
  'det',
  'dim',
  'ker',
  'deg',
  'gcd',
  'lcm',
  'arg',
  'max',
  'min',
  'sup',
  'inf',
  'tr',
  'rank',
  'sgn',
  'Pr',
] as const;

/* an accent over a slot */
const accent = (name: string, mark: string, title: string): Command =>
  structure(
    name,
    title,
    () => ({ ...emptyBox('over', { attributes: { accent: 'true' } }), slots: [[], [token('mo', mark)]] }) as Item,
    0,
    mark,
  );

const fence =
  (open: string, close: string): (() => Item) =>
  () =>
    emptyBox('fence', { open, close });

/** Every command the keyboard knows, by its name. */
export const COMMANDS: readonly Command[] = [
  structure('frac', 'fraction', () => emptyBox('frac'), 0, 'a/b'),
  structure('sqrt', 'square root', () => emptyBox('sqrt'), 0, '√'),
  structure('root', 'n-th root', () => emptyBox('root'), 1, 'ⁿ√'),
  structure('sup', 'superscript', () => emptyBox('sup'), 0, 'xⁿ'),
  structure('sub', 'subscript', () => emptyBox('sub'), 0, 'xₙ'),
  structure('subsup', 'subscript and superscript', () => emptyBox('subsup'), 0, 'xₙᵐ'),
  structure('underset', 'under', () => emptyBox('under'), 0),
  structure('overset', 'over', () => emptyBox('over'), 0),
  structure('lim', 'limit', () => ({ ...emptyBox('under'), slots: [[token('mi', 'lim')], []] }) as Item, 1, 'lim'),
  structure(
    'binom',
    'binomial',
    () => ({
      ...emptyBox('fence', { open: '(', close: ')' }),
      slots: [[{ ...emptyBox('frac', { attributes: { linethickness: '0' } }) }]],
    }),
    0,
    '(ⁿₖ)',
  ),
  structure('matrix', 'matrix', () => emptyTable(2, 2), 0, '[⋮]'),
  structure(
    'pmatrix',
    'matrix in parentheses',
    () => ({ ...emptyBox('fence', { open: '(', close: ')' }), slots: [[emptyTable(2, 2)]] }),
    0,
    '(⋮)',
  ),
  structure(
    'bmatrix',
    'matrix in brackets',
    () => ({ ...emptyBox('fence', { open: '[', close: ']' }), slots: [[emptyTable(2, 2)]] }),
    0,
    '[⋮]',
  ),
  structure(
    'det',
    'determinant',
    () => ({ ...emptyBox('fence', { open: '|', close: '|' }), slots: [[emptyTable(2, 2)]] }),
    0,
    '|⋮|',
  ),
  structure(
    'cases',
    'cases',
    () => ({
      ...emptyBox('fence', { open: '{', close: '' }),
      slots: [[emptyTable(2, 2, { columnalign: 'left left' })]],
    }),
    0,
    '{⋮',
  ),
  structure('aligned', 'aligned system', () => emptyTable(2, 2, { columnalign: 'right left' }), 0, '⋮=⋮'),
  structure('abs', 'absolute value', fence('|', '|'), 0, '|x|'),
  structure('norm', 'norm', fence('‖', '‖'), 0, '‖x‖'),
  structure('floor', 'floor', fence('⌊', '⌋'), 0, '⌊x⌋'),
  structure('ceil', 'ceiling', fence('⌈', '⌉'), 0, '⌈x⌉'),
  structure('angle', 'angle brackets', fence('⟨', '⟩'), 0, '⟨x⟩'),
  accent('vec', '→', 'vector'),
  accent('hat', '^', 'hat'),
  accent('bar', '¯', 'bar'),
  accent('overline', '‾', 'line over'),
  accent('dot', '˙', 'dot'),
  accent('ddot', '¨', 'two dots'),
  accent('tilde', '~', 'tilde'),
  structure(
    'underline',
    'line under',
    () => ({ ...emptyBox('under', { attributes: { accentunder: 'true' } }), slots: [[], [token('mo', '_')]] }) as Item,
  ),
  { name: 'text', made: { kind: 'text' }, title: 'text', group: 'Structures', shows: 'abc' },
  ...LARGE.map(([name, text, title, shape]) => structure(name, title, () => large(text, shape), 1, text)).map(one => ({
    ...one,
    group: 'Large operators',
  })),
  ...FUNCTIONS.map(
    name => ({ name, made: { kind: 'function', text: name }, title: name, group: 'Functions', shows: name }) as Command,
  ),
  ...GREEK.map(([name, text]) => sign(name, text, name, 'Greek', 'mi')),
  ...RELATIONS.map(([name, text, title]) => sign(name, text, title, 'Relations')),
  ...OPERATORS.map(([name, text, title]) =>
    sign(name, text, title, 'Operators', name === 'partial' || name === 'nabla' ? 'mi' : 'mo'),
  ),
  ...ARROWS.map(([name, text, title]) => sign(name, text, title, 'Arrows')),
  ...LETTERLIKE.map(([name, text, title]) => sign(name, text, title, 'Letter-like', 'mi')),
];

/** The words that build up as they are typed, without a \: the functions, the large operators, sqrt and lim, which
    build up at the end of any run of letters, and the Greek letters, which build up only where the whole run of
    letters is their name (so that epsilon is not taken for e and psi). */
export const SUFFIX_WORDS = new Set<string>([...FUNCTIONS, 'sqrt', 'sum', 'prod', 'int', 'oint', 'lim']);
export const WHOLE_WORDS = new Set<string>([...GREEK.map(([name]) => name), 'infty', 'oo']);

/** The pairs and triples of signs that turn into one, as typed (a minus typed is −, a star typed is ⋅). */
export const SHORTCUTS: Readonly<Record<string, string>> = {
  '<=': '≤',
  '>=': '≥',
  '!=': '≠',
  '/=': '≠',
  '->': '→',
  '<-': '←',
  '=>': '⇒',
  '<=>': '⇔',
  '<->': '↔',
  '|->': '↦',
  '+-': '±',
  '-+': '∓',
  '~=': '≅',
  '~~': '≈',
  '==': '≡',
  ':=': '≔',
  '...': '…',
  '<<': '≪',
  '>>': '≫',
};

/** The look-alikes Tab cycles through, right after a sign was typed or made. */
export const VARIANTS: ReadonlyArray<readonly string[]> = [
  ['≤', '⩽', '≦', '≪'],
  ['≥', '⩾', '≧', '≫'],
  ['<', '≺', '⊂', '∈'],
  ['>', '≻', '⊃', '∋'],
  ['=', '≔', '≝', '≡'],
  ['≈', '≃', '≅', '∼'],
  ['≠', '≢', '≉'],
  ['→', '⟶', '↦', '⇀', '⇒'],
  ['⇒', '⟹', '⊢', '⊨'],
  ['⇔', '⟺', '↔', '≡'],
  ['+', '⊕', '∪'],
  ['−', '⊖', '∖'],
  ['⋅', '×', '∘', '⊗', '∗'],
  ['∈', '∉', '∋'],
  ['⊂', '⊆', '⊊', '⊄'],
  ['∪', '⋃', '⊔'],
  ['∩', '⋂', '⊓'],
  ['∧', '⋀'],
  ['∨', '⋁'],
  ['…', '⋯', '⋮', '⋱'],
  ['e', 'ⅇ'],
  ['d', 'ⅆ', '∂'],
  ['i', 'ⅈ', 'ı'],
  ['∞', '∝'],
  ['ε', 'ϵ'],
  ['θ', 'ϑ'],
  ['φ', 'ϕ'],
];
/** The look-alikes of a sign, starting with it, or none. */
export function variantsOf(text: string): readonly string[] | undefined {
  const found = VARIANTS.find(list => list.includes(text));
  if (!found) {
    return undefined;
  }
  const at = found.indexOf(text);
  return [...found.slice(at), ...found.slice(0, at)];
}

/** What a typed character is, as a sign: a minus typed is the minus sign, a star the dot. */
export const SIGN_OF: Readonly<Record<string, string>> = { '-': '−', '*': '⋅' };

/** The commands whose names start with what was typed, the exact one first, then the shortest. */
export function completionsOf(typed: string, commands: readonly Command[] = COMMANDS): Command[] {
  if (!typed) {
    return [];
  }
  const seen = new Set<string>();
  return commands
    .filter(one => one.name.startsWith(typed))
    .sort((a, b) => (a.name === typed ? -1 : b.name === typed ? 1 : a.name.length - b.name.length))
    .filter(one => (seen.has(one.name) ? false : (seen.add(one.name), true)));
}

/** A command by its name. */
export const commandNamed = (name: string, commands: readonly Command[] = COMMANDS): Command | undefined =>
  commands.find(one => one.name === name);

/** The palettes of the Toolbox: each group with its commands, in the order of the groups. */
export const PALETTES = [
  'Structures',
  'Large operators',
  'Functions',
  'Relations',
  'Operators',
  'Arrows',
  'Greek',
  'Letter-like',
] as const;

/** The shape of a structure command's item, where it is one. */
export const shapeOfCommand = (command: Command): Shape | undefined =>
  command.made.kind === 'structure' ? (command.made.item() as { shape?: Shape }).shape : undefined;
