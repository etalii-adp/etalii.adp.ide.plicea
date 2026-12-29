/* What the agent can do with the formulas of a math sheet and their steps. */
import type { AgentFunction } from '../../../../../../core/platform/service/agent';
import {
  CARD,
  type Doc,
  FORMULA,
  PATH,
  PROPERTIES,
  STEP,
  booleanArg,
  cardNamed,
  changed,
  describe,
  numbersArg,
  stepNamed,
  wholeArg,
} from './describe';
import { agentFunction as fn, numberArg, textArg, textsArg } from '../../../../../../core/platform/service/agent-kit';
import { readMml } from '../../format/read';
import {
  addBranch,
  addCard,
  addStep,
  besideAll,
  folded,
  foldsOf,
  itemXml,
  linearOf,
  unfolded,
  withFormula,
  withWhy,
} from '../../../../../libraries/library-math/0.0.1/public';
import { formulaFrom, itemAt, pathOfNumbers, replacedIn, treeOf, withAttribute } from '../../format/edit';
import { findingsOf } from '../../format/findings';
import { present } from '../../../../../../core/platform/present';

export const formulas: ReadonlyArray<AgentFunction<Doc>> = [
  fn(
    'read_sheet',
    'Reads the sheet: every card in reading order with its place, label and steps as linear text, the frames, the folds and what is wrong.',
    {},
    [],
    doc => ({ said: describe(doc) }),
  ),
  fn(
    'read_formula',
    'Reads the formula of one step as linear text (LaTeX), as MathML, or as its tree with the path of every row, by which replace_term, set_property and fold name a part.',
    { step: STEP, as: { type: 'string', enum: ['linear', 'mathml', 'tree'], description: 'How to read it.' } },
    ['step', 'as'],
    (doc, args) => {
      const sheet = readMml(doc).sheet;
      const { step } = stepNamed(sheet, textArg(args, 'step'));
      const as = textArg(args, 'as');
      if (as === 'mathml') {
        return { said: step.formula.map(itemXml).join('') || '(empty)' };
      }
      if (as === 'tree') {
        return { said: treeOf(step.formula).join('\n') || '(empty)' };
      }
      return { said: linearOf(step.formula) || '(empty)' };
    },
  ),
  fn(
    'check_sheet',
    'Lists what is wrong in the sheet, as the Problems do: its markup, names defined twice or not at all, labels that name no card, placeholders left empty.',
    {},
    [],
    doc => {
      const findings = findingsOf(readMml(doc));
      return {
        said: findings.length
          ? findings.map(finding => `${finding.severity}: ${finding.message} (line ${finding.line})`).join('\n')
          : 'Nothing is wrong.',
      };
    },
  ),
  fn(
    'add_card',
    'Adds a card with a chain of steps, one formula a step, at a place, or to the right of a card, or below everything.',
    {
      steps: {
        type: 'array',
        items: { type: 'string' },
        minItems: 1,
        maxItems: 100,
        description: 'The formulas of its steps, from the top. ' + FORMULA.description,
      },
      whys: {
        type: 'array',
        items: { type: 'string' },
        maxItems: 100,
        description: 'The justification of each step, in the same order; an empty text for none.',
      },
      x: { type: 'number', description: 'Where to put it across, in pixels; with y.' },
      y: { type: 'number', description: 'Where to put it down, in pixels; with x.' },
      beside: { ...CARD, description: 'A card to put it to the right of, by its id, where no place is given.' },
      label: { type: 'string', maxLength: 40, description: 'A label of its own, as (A) or Lemma 1.' },
      numbered: {
        type: 'boolean',
        description: 'Numbered in reading order, as (1), (2), where it has no label of its own.',
      },
      definition: { type: 'boolean', description: 'Each step defines the name on its left.' },
    },
    ['steps'],
    (doc, args) => {
      const steps = textsArg(args, 'steps').map(formulaFrom);
      const whys = textsArg(args, 'whys');
      const x = numberArg(args, 'x');
      const y = numberArg(args, 'y');
      if ((x === undefined) !== (y === undefined)) {
        throw new Error('Give both x and y, or neither.');
      }
      const beside = textArg(args, 'beside', true);
      const label = textArg(args, 'label', true);
      const numbered = booleanArg(args, 'numbered');
      const definition = booleanArg(args, 'definition');
      return changed(doc, 'Add card', sheet => {
        const next = beside ? cardNamed(sheet, beside) : undefined;
        const at =
          x !== undefined ? { x, y: present(y, 'y') } : next ? { x: next.x + 420, y: next.y } : besideAll(sheet);
        const made = addCard(sheet, at, steps, {
          ...(label ? { label } : {}),
          ...(numbered ? { numbered } : {}),
          ...(definition ? { definition } : {}),
        });
        let now = made.sheet;
        made.steps.forEach((step, n) => {
          if (whys[n]) {
            now = withWhy(now, step, whys[n]);
          }
        });
        return { sheet: now, made: `Added the card ${made.card} with the steps ${made.steps.join(', ')}.` };
      });
    },
  ),
  fn(
    'add_step',
    'Adds a step to a card: after a step, or at the end of a card. Where no formula is given it starts with the relation of the step before, as = .',
    {
      after: { ...STEP, description: 'The step to add it after, by its id.' },
      card: { ...CARD, description: 'The card to add it at the end of, where after is not given.' },
      formula: FORMULA,
      why: { type: 'string', maxLength: 500, description: 'Its justification, as "subtract 6" or "by (2)".' },
    },
    ['formula'],
    (doc, args) => {
      const after = textArg(args, 'after', true);
      const card = textArg(args, 'card', true);
      if (!after && !card) {
        throw new Error('Name the step to add it after (after) or the card to add it to (card).');
      }
      const formula = textArg(args, 'formula', true);
      const why = textArg(args, 'why', true);
      return changed(doc, 'Add step', sheet => {
        const made = addStep(
          sheet,
          after ? { step: stepNamed(sheet, after).step.id } : { card: cardNamed(sheet, card).id },
          formula ? formulaFrom(formula) : undefined,
        );
        return { sheet: why ? withWhy(made.sheet, made.step, why) : made.sheet, made: `Added the step ${made.step}.` };
      });
    },
  ),
  fn(
    'replace_step',
    'Writes a step anew with another formula; its justification stays.',
    { step: STEP, formula: FORMULA },
    ['step', 'formula'],
    (doc, args) => {
      const id = textArg(args, 'step');
      const formula = formulaFrom(typeof args.formula === 'string' ? args.formula : '');
      return changed(doc, 'Replace step', sheet => ({
        sheet: withFormula(sheet, stepNamed(sheet, id).step.id, formula),
        made: `The step ${id} is ${linearOf(formula)}.`,
      }));
    },
  ),
  fn(
    'set_why',
    'Sets the justification of a step, as "subtract 6 from both sides" or "by (2)": a label of a card in it links to that card. An empty text takes it away.',
    { step: STEP, why: { type: 'string', maxLength: 500, description: 'The justification; empty for none.' } },
    ['step', 'why'],
    (doc, args) => {
      const id = textArg(args, 'step');
      if (typeof args.why !== 'string') {
        throw new Error('why is a text.');
      }
      const why = args.why;
      return changed(doc, 'Set justification', sheet => ({
        sheet: withWhy(sheet, stepNamed(sheet, id).step.id, why),
        made: why.trim() ? `The step ${id} is justified by "${why.trim()}".` : `The step ${id} has no justification.`,
      }));
    },
  ),
  fn(
    'add_branch',
    'Starts a branch from a step: a card of its own to its right, joined to the step by a line, going on from it, as the cases of a discriminant.',
    {
      from: { ...STEP, description: 'The step it goes on from, by its id.' },
      formula: FORMULA,
      why: { type: 'string', maxLength: 500, description: 'The justification of its first step.' },
    },
    ['from'],
    (doc, args) => {
      const from = textArg(args, 'from');
      const formula = textArg(args, 'formula', true);
      const why = textArg(args, 'why', true);
      return changed(doc, 'Add branch', sheet => {
        const made = addBranch(sheet, stepNamed(sheet, from).step.id, 360, formula ? formulaFrom(formula) : undefined);
        return {
          sheet: why ? withWhy(made.sheet, made.step, why) : made.sheet,
          made: `Added the branch card ${made.card} with the step ${made.step}.`,
        };
      });
    },
  ),
  fn(
    'replace_term',
    'Replaces a part of a formula, the items of one of its rows from start up to end, by a formula: the way to change a sub-term without writing the step anew.',
    {
      step: STEP,
      path: PATH,
      start: { type: 'integer', description: 'The place of the first item replaced in that row, from 0.' },
      end: { type: 'integer', description: 'The place after the last item replaced; equal to start to insert.' },
      formula: FORMULA,
    },
    ['step', 'path', 'start', 'end', 'formula'],
    (doc, args) => {
      const id = textArg(args, 'step');
      const path = pathOfNumbers(numbersArg(args, 'path'));
      const start = wholeArg(args, 'start');
      const end = wholeArg(args, 'end');
      const items = formulaFrom(typeof args.formula === 'string' ? args.formula : '');
      return changed(doc, 'Replace term', sheet => {
        const { step } = stepNamed(sheet, id);
        const formula = replacedIn(step.formula, path, start, end, items);
        return { sheet: withFormula(sheet, step.id, formula), made: `The step ${id} is ${linearOf(formula)}.` };
      });
    },
  ),
  fn(
    'set_property',
    'Sets a property of MathML on one token or box of a formula (its look: mathvariant, mathcolor, mathsize, displaystyle, an operator form, a fraction line, a table alignment, an intent); an empty value takes it away.',
    {
      step: STEP,
      path: PATH,
      at: { type: 'integer', description: 'The place of the token or box in that row, from 0.' },
      name: { type: 'string', enum: [...PROPERTIES], description: 'The property.' },
      value: {
        type: 'string',
        maxLength: 200,
        description: 'Its value, as bold, red, 2em or true; empty to take it away.',
      },
    },
    ['step', 'path', 'at', 'name', 'value'],
    (doc, args) => {
      const id = textArg(args, 'step');
      const path = pathOfNumbers(numbersArg(args, 'path'));
      const at = wholeArg(args, 'at');
      const name = textArg(args, 'name');
      if (!(PROPERTIES as readonly string[]).includes(name)) {
        throw new Error(`name is one of ${PROPERTIES.join(', ')}.`);
      }
      if (typeof args.value !== 'string') {
        throw new Error('value is a text.');
      }
      const value = args.value.trim();
      return changed(doc, 'Set property', sheet => {
        const { step } = stepNamed(sheet, id);
        if (!itemAt(step.formula, path, at)) {
          throw new Error('There is no token or box at that place: read_formula with as "tree" lists them.');
        }
        return {
          sheet: withFormula(sheet, step.id, withAttribute(step.formula, path, at, name, value)),
          made: value ? `Set ${name} to ${value}.` : `Took ${name} away.`,
        };
      });
    },
  ),
  fn(
    'fold_term',
    'Folds a part of a formula under a name, as A for a long sub-term: the step shows the name and the part stays in the file where it was, so the meaning does not change.',
    {
      step: STEP,
      path: PATH,
      start: { type: 'integer', description: 'The place of the first item folded in that row, from 0.' },
      end: { type: 'integer', description: 'The place after the last item folded.' },
      name: {
        type: 'string',
        minLength: 1,
        maxLength: 20,
        description: 'The name it shows as: one word or sign, as A or R_1.',
      },
    },
    ['step', 'path', 'start', 'end', 'name'],
    (doc, args) => {
      const id = textArg(args, 'step');
      const path = pathOfNumbers(numbersArg(args, 'path'));
      const start = wholeArg(args, 'start');
      const end = wholeArg(args, 'end');
      const name = textArg(args, 'name');
      if (end <= start) {
        throw new Error('end is after start: a fold holds at least one item.');
      }
      return changed(doc, 'Fold', sheet => ({
        sheet: folded(sheet, stepNamed(sheet, id).step.id, path, start, end, name),
        made: `Folded under ${name}.`,
      }));
    },
  ),
  fn(
    'unfold_term',
    'Unfolds a fold of a step by its name: what it held shows in the step again.',
    { step: STEP, name: { type: 'string', minLength: 1, maxLength: 20, description: 'The name of the fold.' } },
    ['step', 'name'],
    (doc, args) => {
      const id = textArg(args, 'step');
      const name = textArg(args, 'name');
      return changed(doc, 'Unfold', sheet => {
        const { step } = stepNamed(sheet, id);
        if (!foldsOf(step.formula).some(fold => fold.name === name)) {
          throw new Error(`The step ${id} has no fold named ${name}.`);
        }
        return { sheet: unfolded(sheet, step.id, name), made: `Unfolded ${name}.` };
      });
    },
  ),
];
