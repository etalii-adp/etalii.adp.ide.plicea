/* The changes of an OpenMath sheet that work on what its formulas mean (etalii.adp spec 122, FR-030 to FR-039), shared
   by the designer's menus and the agent: a term of a step replaced, a term made a definition of its own and put back,
   a variable renamed, an attribution set on a term. Each takes a sheet and gives a sheet; the layout of a step is drawn
   again from its meaning, its relation kept. */
import {
  addCard,
  formulaOfLinear,
  isSymbol,
  meaningOf,
  readOpenMath,
  sameOm,
  unwritten,
  mapped,
  oma,
  omAt,
  omattr,
  omr,
  oms,
  omv,
  pathOfId,
  referenced,
  removed,
  rowOfOm,
  stepOf,
  walked,
  withFormula,
  withId,
  withOmAt,
  type Notations,
  type OMS,
  type Om,
  type OmPath,
  type Item,
  type Row,
  type Sheet,
  type Step,
} from '../../../../libraries/library-math/0.0.1/public';
import { readPopcorn } from './popcorn';
import { readSheet, relationToken, sheetText, stepMeaning } from './sheet';
import { present } from '../../../../../core/platform/present';

const ASSIGN = oms('prog1', 'assignment');

/** The row of a step from what it means, after its relation where it has one. */
export const stepRow = (om: Om, relation: OMS | undefined, notations: Notations): Row => [
  ...(relation ? [relationToken(relation, notations)] : []),
  ...rowOfOm(om, notations),
];

/** The step with an id on a sheet, or what is wrong. */
export function stepNamed(sheet: Sheet, id: string): Step {
  const found = stepOf(sheet, id);
  if (!found) {
    throw new Error(`No step has the id "${id}". read_sheet lists the steps of each card.`);
  }
  return found.step;
}

/** The path of a term in a step's object: by its id, or by positions from 0 separated by dots, as 1.2 (in an
    application 0 is its symbol and 1 its first argument). */
export function termPath(om: Om, term: string): OmPath {
  const byId = pathOfId(om, term);
  if (byId) {
    return byId;
  }
  if (/^\d+(\.\d+)*$/.test(term)) {
    const path = term.split('.').map(Number);
    if (omAt(om, path)) {
      return path;
    }
    throw new Error(`The step has no term at ${term}.`);
  }
  if (term === '' || term === 'whole') {
    return [];
  }
  throw new Error(`No term of the step has the id "${term}", and it is no path of positions such as 1.2.`);
}

/** The sheet with a step meaning another object, its relation kept. */
export function withMeaning(sheet: Sheet, step: string, change: (om: Om) => Om, notations: Notations): Sheet {
  const meaning = stepMeaning(stepNamed(sheet, step), notations);
  return withFormula(sheet, step, stepRow(change(meaning.om), meaning.relation, notations));
}

/** The sheet with a term of a step replaced. */
export function replacedTerm(sheet: Sheet, step: string, term: string, by: Om, notations: Notations): Sheet {
  return withMeaning(
    sheet,
    step,
    om => withOmAt(om, termPath(om, term), old => (old.id && !by.id ? withId(by, old.id) : by)),
    notations,
  );
}

/* an id not yet given in the sheet, from a name */
function freshId(sheet: Sheet, notations: Notations, wanted: string): string {
  const used = new Set<string>();
  for (const card of sheet.cards) {
    used.add(card.id);
    for (const step of card.steps) {
      used.add(step.id);
      for (const { om } of walked(stepMeaning(step, notations).om)) {
        if (om.id) {
          used.add(om.id);
        }
      }
    }
  }
  const base = wanted.replace(/[^\w.-]/g, '_').replace(/^([^A-Za-z_])/, '_$1') || 'd';
  if (!used.has(base)) {
    return base;
  }
  let n = 2;
  while (used.has(`${base}${n}`)) {
    n++;
  }
  return `${base}${n}`;
}

/** Makes a term of a step a definition of its own (FR-035): a card beside, marked a definition, that assigns the term
    to a name, and the term replaced by a reference to it, which is drawn as the name. */
export function madeDefinition(
  sheet: Sheet,
  step: string,
  term: string,
  name: string,
  notations: Notations,
): { sheet: Sheet; definition: string; card: string } {
  if (!/^[A-Za-z_][\w]*$/.test(name)) {
    throw new Error('A definition is named by a word of letters, digits and _, as f or area.');
  }
  const where = stepOf(sheet, step);
  if (!where) {
    throw new Error(`No step has the id "${step}".`);
  }
  const meaning = stepMeaning(where.step, notations);
  const path = termPath(meaning.om, term);
  if (!path.length) {
    throw new Error('A definition is made of a part of a formula, not of the whole of it.');
  }
  const taken = present(omAt(meaning.om, path), 'omAt(meaning.om, path)');
  const id = freshId(sheet, notations, name);
  const definition = withId(oma(ASSIGN, omv(name), { ...taken, id: undefined }), id);
  const withReference = withFormula(
    sheet,
    step,
    stepRow(
      withOmAt(meaning.om, path, () => omr(`#${id}`)),
      meaning.relation,
      notations,
    ),
  );
  const made = addCard(withReference, { x: where.card.x, y: where.card.y - 100 }, [rowOfOm(definition, notations)], {
    definition: true,
    ...(where.card.frame ? { frame: where.card.frame } : {}),
  });
  return { sheet: made.sheet, definition: id, card: made.card };
}

/** Puts a definition back where it is used (FR-036): every reference to it is replaced by what it assigns, and the step
    that defines it is taken away. */
export function putBack(sheet: Sheet, definition: string, notations: Notations): Sheet {
  let owner: string | undefined;
  let body: Om | undefined;
  for (const card of sheet.cards) {
    for (const step of card.steps) {
      const om = stepMeaning(step, notations).om;
      const path = pathOfId(om, definition);
      if (!path) {
        continue;
      }
      const found = present(omAt(om, path), 'omAt(om, path)');
      if (found.kind !== 'OMA' || !isSymbol(found.head, 'prog1', 'assignment') || found.args.length !== 2) {
        throw new Error(`The object ${definition} assigns nothing: only a definition is put back.`);
      }
      owner = step.id;
      body = present(found.args[1], 'found.args[1]');
    }
  }
  if (!owner || !body) {
    throw new Error(`No definition has the id "${definition}".`);
  }
  const filled = body;
  const put = (om: Om): Om => (om.kind === 'OMR' && referenced(om.href) === definition ? filled : mapped(om, put));
  let now = sheet;
  for (const card of sheet.cards) {
    for (const step of card.steps) {
      if (step.id !== owner) {
        now = withMeaning(now, step.id, put, notations);
      }
    }
  }
  return removed(now, [owner]);
}

/** Renames a variable everywhere in a step, bound or free. */
export function renamedVariable(sheet: Sheet, step: string, from: string, to: string, notations: Notations): Sheet {
  if (!/^[A-Za-z_]\w*$/.test(to)) {
    throw new Error('A variable is named by a word of letters, digits and _.');
  }
  let found = false as boolean;
  const rename = (om: Om): Om => {
    if (om.kind === 'OMV' && om.name === from) {
      found = true;
      return { ...om, name: to };
    }
    return mapped(om, rename);
  };
  const now = withMeaning(sheet, step, rename, notations);
  if (!found) {
    throw new Error(`The step has no variable ${from}.`);
  }
  return now;
}

/** Sets an attribution of a term of a step, or takes it away where no value is given (FR-038). */
export function attributed(
  sheet: Sheet,
  step: string,
  term: string,
  key: OMS,
  value: Om | undefined,
  notations: Notations,
): Sheet {
  return withMeaning(
    sheet,
    step,
    om =>
      withOmAt(om, termPath(om, term), old => {
        const pairs =
          old.kind === 'OMATTR'
            ? old.pairs.filter(pair => !(pair.key.cd === key.cd && pair.key.name === key.name))
            : [];
        const object = old.kind === 'OMATTR' ? old.object : old;
        const next = value ? [...pairs, { key, value }] : pairs;
        return next.length ? { ...omattr(next, object), ...(old.id ? { id: old.id } : {}) } : object;
      }),
    notations,
  );
}

/** The terms of an object with their paths, as the agent reads them: the positions from 0, by dots. */
export const termsOf = (om: Om): Array<{ path: string; om: Om }> =>
  [...walked(om)].filter(({ path }) => path.length).map(({ path, om: one }) => ({ path: path.join('.'), om: one }));

/* the variables of an object, to say what a step uses */
export const variablesOf = (om: Om): string[] => [
  ...new Set([...walked(om)].flatMap(({ om: one }) => (one.kind === 'OMV' ? [one.name] : []))),
];

/** Changes the sheet of a file by an operation, and answers the text it is then with what the operation answered. A
    file that is no XML is refused: it is changed in its text alone. */
export function edited<R>(
  text: string,
  operation: (sheet: Sheet) => { sheet: Sheet; made?: R },
  notations: Notations,
): { text: string; made: R | undefined } {
  const read = readSheet(text, notations);
  if (read.unreadable) {
    throw new Error(`The file is not well-formed XML (${read.unreadable.message}), so it is changed in its text only.`);
  }
  const done = operation(read.sheet);
  return { text: sheetText(read, done.sheet, notations), made: done.made };
}

/** A formula from what a person wrote: OpenMath XML where it starts with <, else Popcorn, else linear text (a subset of
    LaTeX, as x^2 + \frac{1}{2}). */
export function formulaFrom(text: string, notations: Notations): Item[] {
  const source = text.trim();
  if (source.startsWith('<')) {
    const wrapped = source.startsWith('<OMOBJ')
      ? source
      : `<OMOBJ xmlns="http://www.openmath.org/OpenMath">${source}</OMOBJ>`;
    const read = readOpenMath(
      wrapped.includes('xmlns')
        ? wrapped
        : wrapped.replace('<OMOBJ', '<OMOBJ xmlns="http://www.openmath.org/OpenMath"'),
    );
    const om = read.objects[0]?.om;
    if (!om) {
      throw new Error(`The OpenMath is not well-formed: ${read.fault?.message ?? 'it holds no object'}.`);
    }
    return rowOfOm(om, notations);
  }
  const popcorn = readPopcorn(source);
  if (popcorn.om) {
    return rowOfOm(popcorn.om, notations);
  }
  if (/[$]|\b[A-Za-z_]\w*\.[A-Za-z_]/.test(source)) {
    throw new Error(`This is no Popcorn: ${popcorn.fault.message}`);
  }
  return formulaOfLinear(source);
}

/** The path, in what a step means, of the term a part of its formula is: the first term of the step that means the
    same as the part. */
export function termOfItems(step: Step, items: readonly Item[], notations: Notations): OmPath | undefined {
  const wanted = unwritten(meaningOf(items, notations).om);
  const om = stepMeaning(step, notations).om;
  for (const { om: one, path } of walked(om)) {
    if (path.length && sameOm(unwritten(one), wanted)) {
      return path;
    }
  }
  return undefined;
}
