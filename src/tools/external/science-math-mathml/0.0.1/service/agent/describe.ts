/* What the agent is told of a sheet of formulas, and how it names a card and a step. */
import type { AgentDone, AgentParameter } from '../../../../../../core/platform/service/agent';
import { numberArg } from '../../../../../../core/platform/service/agent-kit';
import {
  type Sheet,
  cardOf,
  definitionsOf,
  foldsOf,
  labelsOf,
  linearOf,
  readingOrder,
  stepOf,
} from '../../../../../libraries/library-math/0.0.1/public';
import { edited } from '../../format/edit';
import { findingsOf } from '../../format/findings';
import { readMml } from '../../format/read';

export type Doc = string;
type Args = Readonly<Record<string, unknown>>;

export const CARD: AgentParameter = { type: 'string', description: 'A card, by its id as read_sheet lists it.' };
export const STEP: AgentParameter = {
  type: 'string',
  description: 'A step of a card, by its id as read_sheet lists it.',
};
export const FORMULA: AgentParameter = {
  type: 'string',
  minLength: 0,
  maxLength: 20000,
  description:
    'A formula as linear text, a subset of LaTeX (x^2 + \\frac{a}{b} = \\sqrt{c}, \\sum_{i=1}^{n} i, \\begin{pmatrix} a & b \\\\ c & d \\end{pmatrix}), or as MathML (starting with <).',
};
export const PATH: AgentParameter = {
  type: 'array',
  items: { type: 'integer' },
  maxItems: 64,
  description:
    'Where a row of the formula is: pairs of whole numbers, the place of a box in its row and the number of its slot, from the top row; empty for the top row. read_formula with as "tree" lists them.',
};
export const PROPERTIES = [
  'mathvariant',
  'mathcolor',
  'mathbackground',
  'mathsize',
  'displaystyle',
  'scriptlevel',
  'form',
  'stretchy',
  'largeop',
  'movablelimits',
  'lspace',
  'rspace',
  'linethickness',
  'columnalign',
  'rowalign',
  'columnspacing',
  'rowspacing',
  'columnlines',
  'rowlines',
  'frame',
  'intent',
  'arg',
] as const;

/* a whole number of an argument that is needed */
export function wholeArg(args: Args, name: string): number {
  const value = numberArg(args, name, true);
  if (value === undefined) {
    throw new Error(`${name} is a whole number.`);
  }
  return value;
}
/* An argument of the agent that is yes or no. */
export function booleanArg(args: Args, name: string): boolean | undefined {
  const value = args[name];
  if (value === undefined || value === null) {
    return undefined;
  }
  if (typeof value === 'boolean') {
    return value;
  }
  throw new Error(`${name} is true or false.`);
}
/* An argument of the agent that is a list of numbers. */
export function numbersArg(args: Args, name: string): number[] {
  const value = args[name];
  if (value === undefined || value === null) {
    return [];
  }
  if (Array.isArray(value) && value.every(one => typeof one === 'number' && Number.isInteger(one))) {
    return value as number[];
  }
  throw new Error(`${name} is a list of whole numbers.`);
}
export const stepNamed = (sheet: Sheet, id: string): NonNullable<ReturnType<typeof stepOf>> => {
  const found = stepOf(sheet, id);
  if (!found) {
    throw new Error(`No step has the id "${id}". read_sheet lists the steps of each card.`);
  }
  return found;
};
export const cardNamed = (sheet: Sheet, id: string): NonNullable<ReturnType<typeof cardOf>> => {
  const found = cardOf(sheet, id) ?? sheet.cards.find(card => labelsOf(sheet).get(card.id) === id);
  if (!found) {
    throw new Error(`No card has the id or label "${id}". read_sheet lists the cards.`);
  }
  return found;
};

/* a change of the sheet, answered with what it made and what is wrong afterwards */
export function changed(
  doc: Doc,
  label: string,
  operation: (sheet: Sheet) => { sheet: Sheet; made: string },
): AgentDone<Doc> {
  const done = edited(doc, operation);
  const problems = findingsOf(readMml(done.text)).filter(finding => finding.severity === 'error');
  const said = problems.length
    ? `${done.made} Problems now: ${problems.map(finding => finding.message).join(' ')}`
    : (done.made ?? 'Done.');
  return { said, document: done.text, label };
}

/** The sheet in words: its cards in reading order, each with its place, label, marks and steps, and its frames. */
export function describe(doc: Doc): string {
  const read = readMml(doc);
  if (read.form === 'fault') {
    return `${read.findings[0]?.message ?? 'The file is not well-formed XML.'} Change it as text first.`;
  }
  const sheet = read.sheet;
  if (!sheet.cards.length) {
    return 'The sheet has no cards yet.';
  }
  const labels = labelsOf(sheet);
  const lines: string[] = [
    `${sheet.cards.length} card${sheet.cards.length === 1 ? '' : 's'}${read.form === 'plain' ? ' (a file of plain MathML: it becomes a sheet when changed)' : ''}.`,
  ];
  for (const card of readingOrder(sheet)) {
    const marks = [
      labels.get(card.id) ? `label ${labels.get(card.id)}${card.label ? '' : ' (numbered)'}` : '',
      card.definition ? 'definition' : '',
      card.frame ? `in frame ${card.frame}` : '',
      card.from ? `branches from step ${card.from}` : '',
    ].filter(Boolean);
    lines.push('', `Card ${card.id} at (${card.x}, ${card.y})${marks.length ? ', ' + marks.join(', ') : ''}:`);
    for (const step of card.steps) {
      const folds = foldsOf(step.formula).map(fold => `${fold.name} = ${linearOf(fold.box.slots[0] ?? [])}`);
      lines.push(
        `  Step ${step.id}: ${linearOf(step.formula) || '(empty)'}${step.why ? `   [${step.why}]` : ''}${folds.length ? `   folds: ${folds.join('; ')}` : ''}`,
      );
    }
  }
  if (sheet.frames.length) {
    lines.push('', 'Frames:');
    for (const frame of sheet.frames) {
      lines.push(
        `  Frame ${frame.id} "${frame.title}" at (${frame.x}, ${frame.y}), ${frame.width}×${frame.height}${frame.collapsed ? ', collapsed' : ''}`,
      );
    }
  }
  const defined = [...definitionsOf(sheet).keys()];
  if (defined.length) {
    lines.push('', `Defined on the sheet: ${defined.join(', ')}.`);
  }
  const findings = findingsOf(read);
  if (findings.length) {
    lines.push(
      '',
      'What is wrong:',
      ...findings.map(finding => `  ${finding.severity}: ${finding.message} (line ${finding.line})`),
    );
  }
  return lines.join('\n');
}
