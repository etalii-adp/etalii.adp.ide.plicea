/* The functions of the agent that read an OpenMath sheet and write its formulas. */
import type { AgentFunction } from '../../../../../../core/platform/service/agent';
import {
  type Doc,
  POPCORN,
  RELATION,
  STEP,
  TERM,
  WHY,
  changed,
  describe,
  formulaArg,
  notations,
  placeArg,
  shown,
  symbolArg,
  symbolSaid,
} from './describe';
import { agentFunction as fn, numberArg, textArg } from '../../../../../../core/platform/service/agent-kit';
import { carriedIndex, searched } from '../../format/dictionaries';
import {
  addBranch,
  addCard,
  addStep,
  besideAll,
  cardOf,
  oms,
  stepOf,
  withFormula,
  withWhy,
} from '../../../../../libraries/library-math/0.0.1/public';
import { madeDefinition, putBack, replacedTerm, stepNamed, stepRow, withMeaning } from '../../format/edit';
import { stepMeaning } from '../../format/sheet';

/** The functions of the agent that read an OpenMath sheet and write its formulas. */
export const formulaFunctions: ReadonlyArray<AgentFunction<Doc>> = [
  fn(
    'read_sheet',
    'Reads the sheet: every card with its id, place and marks, its steps as Popcorn with their relations and reasons, the frames, and what is wrong.',
    {},
    [],
    doc => ({ said: describe(doc) }),
  ),
  fn(
    'find_symbols',
    'Finds symbols of the content dictionaries by a word of their name or description, as plus, sine or derivative.',
    {
      query: { type: 'string', minLength: 1, maxLength: 200, description: 'A word or a few words.' },
      limit: { type: 'integer', minimum: 1, maximum: 50, description: 'How many at most; 20 where not given.' },
    },
    ['query'],
    (_doc, args) => {
      const found = searched(carriedIndex(), textArg(args, 'query'), numberArg(args, 'limit', true) ?? 20);
      return { said: found.length ? found.map(symbolSaid).join('\n') : 'No symbol matches; try another word.' };
    },
  ),
  fn(
    'describe_symbol',
    'Describes one symbol: its role, its arguments and what its dictionary says of it.',
    {
      cd: { type: 'string', minLength: 1, description: 'Its dictionary, as arith1.' },
      name: { type: 'string', minLength: 1, description: 'Its name, as plus.' },
    },
    ['cd', 'name'],
    (_doc, args) => {
      const cd = textArg(args, 'cd');
      const name = textArg(args, 'name');
      const symbol = carriedIndex().symbol(cd, name);
      if (!symbol) {
        throw new Error(`No dictionary here has the symbol ${cd}.${name}; find_symbols finds one by a word.`);
      }
      return { said: symbolSaid(symbol) };
    },
  ),
  fn(
    'add_formula',
    'Adds a card with a formula, at a place or below the others.',
    {
      popcorn: POPCORN,
      x: { type: 'number', description: 'Where across, in pixels of the canvas.' },
      y: { type: 'number', description: 'Where down, in pixels of the canvas.' },
      label: { type: 'string', maxLength: 120, description: 'A label the card is shown and referred to by.' },
    },
    ['popcorn'],
    (doc, args) => {
      const om = formulaArg(args, 'popcorn');
      const label = textArg(args, 'label', true);
      const at = placeArg(args);
      return changed(doc, 'Add formula', sheet => {
        const made = addCard(
          sheet,
          at ?? besideAll(sheet),
          [stepRow(om, undefined, notations())],
          label ? { label } : {},
        );
        return { sheet: made.sheet, said: `Added card ${made.card} with step ${made.steps[0]}: ${shown(om)}.` };
      });
    },
  ),
  fn(
    'add_step',
    'Adds a step that goes on from another (or at the end of a card), with its relation to the step before and why it follows.',
    {
      after: {
        type: 'string',
        minLength: 1,
        description: 'A step to put it after, or a card to put it at the end of, by id.',
      },
      popcorn: POPCORN,
      relation: RELATION,
      why: WHY,
    },
    ['after', 'popcorn'],
    (doc, args) => {
      const after = textArg(args, 'after');
      const om = formulaArg(args, 'popcorn');
      const relation = symbolArg(args, 'relation', true) ?? oms('relation1', 'eq');
      const why = textArg(args, 'why', true);
      return changed(doc, 'Add step', sheet => {
        const where = stepOf(sheet, after) ? { step: after } : cardOf(sheet, after) ? { card: after } : undefined;
        if (!where) {
          throw new Error(`No card or step has the id "${after}".`);
        }
        const made = addStep(sheet, where, stepRow(om, relation, notations()));
        return {
          sheet: why ? withWhy(made.sheet, made.step, why) : made.sheet,
          said: `Added step ${made.step}: ${relation.name} ${shown(om)}.`,
        };
      });
    },
  ),
  fn(
    'add_branch',
    'Starts a branch from a step: a card of its own beside it that goes on from it another way.',
    { from: STEP, popcorn: POPCORN, relation: RELATION },
    ['from', 'popcorn'],
    (doc, args) => {
      const from = textArg(args, 'from');
      const om = formulaArg(args, 'popcorn');
      const relation = symbolArg(args, 'relation', true) ?? oms('relation1', 'eq');
      return changed(doc, 'Add branch', sheet => {
        stepNamed(sheet, from);
        const made = addBranch(sheet, from, 320, stepRow(om, relation, notations()));
        return {
          sheet: made.sheet,
          said: `Added card ${made.card} branching from step ${from}, with step ${made.step}.`,
        };
      });
    },
  ),
  fn(
    'replace_formula',
    'Replaces the formula of a step, keeping its relation and reason.',
    { step: STEP, popcorn: POPCORN },
    ['step', 'popcorn'],
    (doc, args) => {
      const step = textArg(args, 'step');
      const om = formulaArg(args, 'popcorn');
      return changed(doc, 'Replace formula', sheet => ({
        sheet: withMeaning(sheet, step, () => om, notations()),
        said: `Step ${step} is now ${shown(om)}.`,
      }));
    },
  ),
  fn(
    'replace_term',
    'Replaces one term of a step with another formula, keeping the rest of the step.',
    { step: STEP, term: TERM, popcorn: POPCORN },
    ['step', 'term', 'popcorn'],
    (doc, args) => {
      const step = textArg(args, 'step');
      const term = textArg(args, 'term');
      const om = formulaArg(args, 'popcorn');
      return changed(doc, 'Replace term', sheet => {
        const next = replacedTerm(sheet, step, term, om, notations());
        return {
          sheet: next,
          said: `Step ${step} is now ${shown(stepMeaning(stepNamed(next, step), notations()).om)}.`,
        };
      });
    },
  ),
  fn(
    'set_step',
    'Sets the relation of a step to the one before and why it follows.',
    {
      step: STEP,
      relation: {
        ...RELATION,
        description: `${RELATION.description} none takes the relation away, for the first step of a card.`,
      },
      why: { ...WHY, description: `${WHY.description} Empty takes it away.` },
    },
    ['step'],
    (doc, args) => {
      const step = textArg(args, 'step');
      const none = args.relation === 'none';
      const relation = none ? undefined : symbolArg(args, 'relation', true);
      const why = typeof args.why === 'string' ? args.why : undefined;
      if (args.why !== undefined && args.why !== null && why === undefined) {
        throw new Error('why is a text.');
      }
      return changed(doc, 'Set step', sheet => {
        let next = sheet;
        if (relation || none) {
          const meaning = stepMeaning(stepNamed(sheet, step), notations());
          next = withFormula(next, step, stepRow(meaning.om, relation, notations()));
        }
        if (why !== undefined) {
          next = withWhy(next, step, why);
        }
        return { sheet: next, said: `Step ${step} is set.` };
      });
    },
  ),
  fn(
    'make_definition',
    'Makes a term of a step a definition of its own: a card beside it assigns the term to a name, and the step refers to it by that name.',
    {
      step: STEP,
      term: TERM,
      name: {
        type: 'string',
        minLength: 1,
        maxLength: 40,
        description: 'The name it is defined as, a word as f or area.',
      },
    },
    ['step', 'term', 'name'],
    (doc, args) => {
      const step = textArg(args, 'step');
      const term = textArg(args, 'term');
      const name = textArg(args, 'name');
      return changed(doc, 'Make definition', sheet => {
        const made = madeDefinition(sheet, step, term, name, notations());
        return {
          sheet: made.sheet,
          said: `Defined ${name} as ${made.definition} on card ${made.card}; step ${step} refers to it as #${made.definition}.`,
        };
      });
    },
  ),
  fn(
    'put_definition_back',
    'Puts a definition back where it is used: every reference to it is replaced by what it assigns, and its step goes.',
    {
      definition: {
        type: 'string',
        minLength: 1,
        description: 'The id of the definition, as read_sheet shows it after a colon.',
      },
    },
    ['definition'],
    (doc, args) => {
      const definition = textArg(args, 'definition');
      return changed(doc, 'Put definition back', sheet => ({
        sheet: putBack(sheet, definition, notations()),
        said: `Put ${definition} back where it was used.`,
      }));
    },
  ),
];
