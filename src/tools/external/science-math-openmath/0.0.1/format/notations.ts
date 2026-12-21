/* How the OpenMath Designer draws each symbol of the content dictionaries it carries, and reads typed signs and words
   back as symbols (etalii.adp spec 122, FR-011, FR-027, FR-028, R3). The forms are those of the shared library
   (library-math/notation.ts); this table says which symbol takes which. Precedences, from loose to tight: binders 1,
   equivalence 2, implication 3, or 4, and 5, not 6, relations 10, set union 20, intersection 21, set difference 22,
   plus and minus 30, large operators 35, times and divide 40, unary minus 45, power by its box, factorial 60, function
   application 70. A symbol with no row here is drawn as its name applied to its arguments. */
import { oms, type Form, type Notations, type OMS } from '../../../../libraries/library-math/0.0.1/public';
import { carriedIndex, type DictionaryIndex } from './dictionaries';

const infix = (sign: string, precedence: number, assoc: 'left' | 'right' | 'none' = 'left'): Form => ({
  kind: 'infix',
  sign,
  precedence,
  assoc,
});
const prefix = (sign: string, precedence: number): Form => ({ kind: 'prefix', sign, precedence });
const fn = (text: string): Form => ({ kind: 'function', text });
const constant = (text: string, tag: 'mi' | 'mo' | 'mn' = 'mi'): Form => ({ kind: 'constant', text, tag });
const enclosed = (open: string, close: string): Form => ({ kind: 'enclosed', open, close });
const fence = (open: string, close: string): Form => ({ kind: 'fence', open, close });
const relation = (sign: string): Form => infix(sign, 10, 'none');

/* every symbol with a form of its own, by cd.name */
const TABLE: Readonly<Record<string, Form>> = {
  /* arith1 */
  'arith1.plus': infix('+', 30),
  'arith1.minus': infix('−', 30, 'none'),
  'arith1.unary_minus': prefix('−', 45),
  'arith1.times': infix('⋅', 40),
  'arith1.divide': { kind: 'fraction' },
  'arith1.power': { kind: 'power' },
  'arith1.root': { kind: 'root' },
  'arith1.abs': fence('|', '|'),
  'arith1.sum': { kind: 'sum', sign: '∑' },
  'arith1.product': { kind: 'sum', sign: '∏' },
  'arith1.gcd': fn('gcd'),
  'arith1.lcm': fn('lcm'),
  /* relations and logic */
  'relation1.eq': relation('='),
  'relation1.neq': relation('≠'),
  'relation1.lt': relation('<'),
  'relation1.gt': relation('>'),
  'relation1.leq': relation('≤'),
  'relation1.geq': relation('≥'),
  'relation1.approx': relation('≈'),
  'logic1.and': infix('∧', 5),
  'logic1.or': infix('∨', 4),
  'logic1.xor': infix('⊻', 4),
  'logic1.not': prefix('¬', 6),
  'logic1.implies': infix('⇒', 3, 'right'),
  'logic1.equivalent': infix('⇔', 2, 'none'),
  'logic1.true': constant('true'),
  'logic1.false': constant('false'),
  'quant1.forall': { kind: 'binder', sign: '∀' },
  'quant1.exists': { kind: 'binder', sign: '∃' },
  'fns1.lambda': { kind: 'binder', sign: 'λ' },
  /* numbers */
  'nums1.pi': constant('π'),
  'nums1.e': constant('e'),
  'nums1.i': constant('i'),
  'nums1.infinity': constant('∞'),
  'nums1.NaN': constant('NaN'),
  'nums1.gamma': constant('γ'),
  'integer1.factorial': { kind: 'postfix', sign: '!', precedence: 60 },
  'integer1.quotient': fn('quotient'),
  'integer1.remainder': fn('rem'),
  'integer1.factorof': relation('∣'),
  'rounding1.floor': fence('⌊', '⌋'),
  'rounding1.ceiling': fence('⌈', '⌉'),
  'rounding1.round': fn('round'),
  'rounding1.trunc': fn('trunc'),
  'minmax1.max': fn('max'),
  'minmax1.min': fn('min'),
  'complex1.conjugate': fn('conj'),
  'complex1.real': fn('Re'),
  'complex1.imaginary': fn('Im'),
  'complex1.argument': fn('arg'),
  'combinat1.binomial': fn('binomial'),
  /* sets */
  'set1.set': enclosed('{', '}'),
  'set1.in': relation('∈'),
  'set1.notin': relation('∉'),
  'set1.subset': relation('⊆'),
  'set1.prsubset': relation('⊂'),
  'set1.notsubset': relation('⊈'),
  'set1.notprsubset': relation('⊄'),
  'set1.union': infix('∪', 20),
  'set1.intersect': infix('∩', 21),
  'set1.setdiff': infix('∖', 22, 'none'),
  'set1.cartesian_product': infix('×', 23),
  'set1.emptyset': constant('∅'),
  'set1.size': fence('|', '|'),
  'setname1.N': constant('ℕ'),
  'setname1.Z': constant('ℤ'),
  'setname1.Q': constant('ℚ'),
  'setname1.R': constant('ℝ'),
  'setname1.C': constant('ℂ'),
  'setname1.P': constant('ℙ'),
  'list1.list': enclosed('[', ']'),
  'interval1.interval_cc': enclosed('[', ']'),
  'interval1.interval_oo': enclosed('(', ')'),
  'interval1.interval_co': enclosed('[', ')'),
  'interval1.interval_oc': enclosed('(', ']'),
  'interval1.interval': enclosed('[', ']'),
  'interval1.integer_interval': enclosed('⟦', '⟧'),
  'multiset1.multiset': enclosed('⦃', '⦄'),
  /* calculus and functions */
  'calculus1.int': { kind: 'integral' },
  'calculus1.defint': { kind: 'definite-integral' },
  'calculus1.diff': fn('D'),
  'calculus1.partialdiff': fn('∂'),
  'limit1.limit': { kind: 'limit' },
  'fns1.compose': infix('∘', 40),
  'fns1.identity': constant('id'),
  'fns1.inverse': fn('inverse'),
  'fns1.domain': fn('dom'),
  'fns1.range': fn('ran'),
  'veccalc1.grad': prefix('∇', 45),
  'veccalc1.divergence': fn('div'),
  'veccalc1.curl': fn('curl'),
  'veccalc1.Laplacian': prefix('∇²', 45),
  /* linear algebra */
  'linalg2.matrix': { kind: 'matrix', row: oms('linalg2', 'matrixrow') },
  'linalg2.vector': enclosed('(', ')'),
  'linalg1.determinant': fn('det'),
  'linalg1.transpose': fn('transpose'),
  'linalg1.scalarproduct': infix('·', 40, 'none'),
  'linalg1.outerproduct': infix('⊗', 40),
  'linalg1.vectorproduct': infix('×', 40, 'none'),
  /* cases and programs */
  'piece1.piecewise': { kind: 'piecewise', piece: oms('piece1', 'piece'), otherwise: oms('piece1', 'otherwise') },
  'prog1.assignment': infix('≔', 9, 'none'),
  /* statistics */
  's_data1.mean': fn('mean'),
  's_data1.sdev': fn('sdev'),
  's_data1.variance': fn('var'),
  's_data1.median': fn('median'),
  's_data1.mode': fn('mode'),
  's_dist1.mean': fn('E'),
  's_dist1.sdev': fn('σ'),
  's_dist1.variance': fn('Var'),
  /* what remains of the official dictionaries: drawn by a name of its own */
  'alg1.zero': constant('0', 'mn'),
  'alg1.one': constant('1', 'mn'),
  'bigfloat1.bigfloat': fn('bigfloat'),
  'bigfloat1.bigfloatprec': fn('bigfloatprec'),
  'calculus1.nthdiff': fn('Dⁿ'),
  'calculus1.partialdiffdegree': fn('∂ⁿ'),
  'complex1.complex_cartesian': fn('complex'),
  'complex1.complex_polar': fn('polar'),
  'fns1.restriction': fn('restrict'),
  'fns1.domainofapplication': fn('domainofapplication'),
  'fns1.image': fn('image'),
  'fns1.left_inverse': fn('left_inverse'),
  'fns1.right_inverse': fn('right_inverse'),
  'fns1.left_compose': fn('left_compose'),
  'fns2.kernel': fn('ker'),
  'fns2.apply_to_list': fn('apply_to_list'),
  'fns2.predicate_on_list': fn('predicate_on_list'),
  'fns2.right_compose': fn('right_compose'),
  'interval1.oriented_interval': fn('oriented_interval'),
  'limit1.both_sides': constant('both_sides'),
  'limit1.above': constant('above'),
  'limit1.below': constant('below'),
  'limit1.null': constant('null'),
  'linalg1.vector_selector': fn('select'),
  'linalg1.matrix_selector': fn('matrix_select'),
  'linalg2.matrixrow': fn('row'),
  'list1.map': fn('map'),
  'list1.suchthat': fn('suchthat'),
  'logic1.nand': infix('⊼', 5),
  'logic1.nor': infix('⊽', 4),
  'logic1.xnor': fn('xnor'),
  'multiset1.size': fence('|', '|'),
  'multiset1.cartesian_product': infix('×', 23),
  'multiset1.emptyset': constant('∅'),
  'multiset1.intersect': infix('∩', 21),
  'multiset1.union': infix('∪', 20),
  'multiset1.setdiff': infix('∖', 22, 'none'),
  'multiset1.subset': relation('⊆'),
  'multiset1.in': relation('∈'),
  'multiset1.notin': relation('∉'),
  'multiset1.prsubset': relation('⊂'),
  'multiset1.notsubset': relation('⊈'),
  'multiset1.notprsubset': relation('⊄'),
  'nums1.based_integer': fn('based_integer'),
  'nums1.based_float': fn('based_float'),
  'nums1.rational': { kind: 'fraction' },
  'piece1.piece': fn('piece'),
  'piece1.otherwise': fn('otherwise'),
  'relation3.is_relation': fn('is_relation'),
  'relation3.equivalence_closure': fn('equivalence_closure'),
  'relation3.transitive_closure': fn('transitive_closure'),
  'relation3.reflexive_closure': fn('reflexive_closure'),
  'relation3.symmetric_closure': fn('symmetric_closure'),
  'relation3.is_transitive': fn('is_transitive'),
  'relation3.is_reflexive': fn('is_reflexive'),
  'relation3.is_symmetric': fn('is_symmetric'),
  'relation3.is_equivalence': fn('is_equivalence'),
  'relation3.class': fn('class'),
  'relation3.classes': fn('classes'),
  's_data1.moment': fn('moment'),
  's_dist1.moment': fn('moment'),
  'set1.map': fn('map'),
  'set1.suchthat': fn('suchthat'),
};

/* the transcendental functions, all drawn by their usual names */
for (const name of [
  'sin',
  'cos',
  'tan',
  'sec',
  'csc',
  'cot',
  'sinh',
  'cosh',
  'tanh',
  'sech',
  'csch',
  'coth',
  'arcsin',
  'arccos',
  'arctan',
  'arcsec',
  'arccsc',
  'arccot',
  'arcsinh',
  'arccosh',
  'arctanh',
  'arcsech',
  'arccsch',
  'arccoth',
  'exp',
  'ln',
  'log',
]) {
  (TABLE as Record<string, Form>)[`transc1.${name}`] = fn(name);
}

/* typed signs that are operators, by their place; a sign drawn by the keyboard as another (- as −, * as ⋅) is both */
const INFIX: Readonly<Record<string, string>> = {
  '+': 'arith1.plus',
  '−': 'arith1.minus',
  '-': 'arith1.minus',
  '⋅': 'arith1.times',
  '*': 'arith1.times',
  '×': 'arith1.times',
  '·': 'arith1.times',
  '÷': 'arith1.divide',
  '=': 'relation1.eq',
  '≠': 'relation1.neq',
  '<': 'relation1.lt',
  '>': 'relation1.gt',
  '≤': 'relation1.leq',
  '⩽': 'relation1.leq',
  '≥': 'relation1.geq',
  '⩾': 'relation1.geq',
  '≈': 'relation1.approx',
  '∧': 'logic1.and',
  '∨': 'logic1.or',
  '⇒': 'logic1.implies',
  '⟹': 'logic1.implies',
  '→': 'logic1.implies',
  '⇔': 'logic1.equivalent',
  '⟺': 'logic1.equivalent',
  '∈': 'set1.in',
  '∉': 'set1.notin',
  '⊆': 'set1.subset',
  '⊂': 'set1.prsubset',
  '∪': 'set1.union',
  '∩': 'set1.intersect',
  '∖': 'set1.setdiff',
  '∘': 'fns1.compose',
  '≔': 'prog1.assignment',
  ':=': 'prog1.assignment',
  '⊗': 'linalg1.outerproduct',
  '∣': 'integer1.factorof',
};
const PREFIX: Readonly<Record<string, string>> = {
  '−': 'arith1.unary_minus',
  '-': 'arith1.unary_minus',
  '¬': 'logic1.not',
  '∇': 'veccalc1.grad',
  '∀': 'quant1.forall',
  '∃': 'quant1.exists',
  λ: 'fns1.lambda',
};
const POSTFIX: Readonly<Record<string, string>> = { '!': 'integer1.factorial' };

/* typed words and signs that are functions or constants; e and i may be meant as variables of those names */
const AMBIGUOUS = new Set(['e', 'i']);
const WORDS: Record<string, string> = {
  π: 'nums1.pi',
  pi: 'nums1.pi',
  e: 'nums1.e',
  i: 'nums1.i',
  ⅇ: 'nums1.e',
  ⅈ: 'nums1.i',
  '∞': 'nums1.infinity',
  true: 'logic1.true',
  false: 'logic1.false',
  '∅': 'set1.emptyset',
  ℕ: 'setname1.N',
  ℤ: 'setname1.Z',
  ℚ: 'setname1.Q',
  ℝ: 'setname1.R',
  ℂ: 'setname1.C',
  '⌊⌋': 'rounding1.floor',
  '⌈⌉': 'rounding1.ceiling',
  '||': 'arith1.abs',
};

const symbolOf = (whole: string): OMS => {
  const at = whole.indexOf('.');
  return oms(whole.slice(0, at), whole.slice(at + 1));
};
/* every function name of the table is a word too: sin, gcd, det */
for (const [whole, form] of Object.entries(TABLE)) {
  if (form.kind === 'function' && !(form.text in WORDS)) {
    WORDS[form.text] = whole;
  }
}

/** The notations of the designer over an index of dictionaries: the table above, the binders the dictionaries name, and
    the name of what a reference names, where the sheet gives one. */
export function notationsOf(
  index: DictionaryIndex = carriedIndex(),
  referenceName?: (href: string) => string | undefined,
): Notations {
  return {
    form: symbol => TABLE[`${symbol.cd}.${symbol.name}`],
    operator: (sign, place) => {
      const found = (place === 'infix' ? INFIX : place === 'prefix' ? PREFIX : POSTFIX)[sign];
      return found ? symbolOf(found) : undefined;
    },
    word: text => {
      const found = WORDS[text];
      return found ? { symbol: symbolOf(found), ...(AMBIGUOUS.has(text) ? { ambiguous: true } : {}) } : undefined;
    },
    binds: symbol =>
      index.symbol(symbol.cd, symbol.name)?.role === 'binder' ||
      TABLE[`${symbol.cd}.${symbol.name}`]?.kind === 'binder',
    ...(referenceName ? { referenceName } : {}),
  };
}

/** Whether a symbol has a form of its own in the table (SC-004). */
export const hasNotation = (symbol: { readonly cd: string; readonly name: string }): boolean =>
  `${symbol.cd}.${symbol.name}` in TABLE;
