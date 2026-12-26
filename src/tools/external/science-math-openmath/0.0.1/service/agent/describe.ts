/* What the agent is told of an OpenMath sheet, and how it writes a formula and names a card. */
import type { AgentDone, AgentParameter } from '../../../../../../core/platform/service/agent';
import {
  type Notations,
  type OMS,
  type Om,
  type Sheet,
  oms,
  readingOrder,
} from '../../../../../libraries/library-math/0.0.1/public';
import { notationsOf } from '../../format/notations';
import { numberArg, textArg } from '../../../../../../core/platform/service/agent-kit';
import { readPopcorn } from '../../format/popcorn';
import { type SymbolEntry, carriedIndex } from '../../format/dictionaries';
import { type SheetRead, readSheet, sheetText, stepMeaning } from '../../format/sheet';
import { popcornOf } from '../../format/popcorn-of';
import { findingsOf } from '../../format/findings';

export type Doc = string;
type Args = Readonly<Record<string, unknown>>;

/* the parameters several functions share */
export const POPCORN: AgentParameter = {
  type: 'string',
  minLength: 1,
  maxLength: 4000,
  description:
    'A formula in Popcorn, the linear syntax of OpenMath: variables $x, symbols cd.name (arith1.plus), application f(a, b), binding binder[$x -> body] (fns1.lambda[$x -> $x ^ 2]), operators + - * / ^ = != < <= > >= and or ==> <=> := .. // , unary -, lists [a, b], sets {a, b}, numbers 2 and 1.5, strings "text", a reference #id and an id after a term as ($x + 1):t1.',
};
export const STEP: AgentParameter = {
  type: 'string',
  minLength: 1,
  description: 'A step, by its id as read_sheet lists it.',
};
export const TERM: AgentParameter = {
  type: 'string',
  minLength: 1,
  description:
    'A term of the step: by its id (read_sheet shows ids after a colon, as :t1), or by its path of positions from 0 separated by dots, as read_sheet lists the terms (in an application 0 is its symbol and 1 its first argument).',
};
export const RELATION: AgentParameter = {
  type: 'string',
  description:
    'The relation of the step to the one before, as a symbol cd.name: relation1.eq (=, the default), relation1.leq, relation1.lt, relation1.approx, logic1.implies, logic1.equivalent and so on.',
};
export const WHY: AgentParameter = {
  type: 'string',
  maxLength: 400,
  description: 'Why the step follows, in a few words; a label as (1) names the card it refers to.',
};
export const CARDS: AgentParameter = {
  type: 'array',
  items: { type: 'string' },
  minItems: 1,
  maxItems: 500,
  description: 'Cards, by their ids as read_sheet lists them.',
};

/* the notation of the carried dictionaries, made once */
let kept: Notations | undefined;
export const notations = (): Notations => (kept ??= notationsOf());

/* a formula given as Popcorn, or what is wrong with it */
export function formulaArg(args: Args, name: string): Om {
  const text = textArg(args, name);
  const read = readPopcorn(text);
  if (read.fault) {
    throw new Error(
      `${name} is no formula of Popcorn: ${read.fault.message}${read.fault.column ? ` (column ${read.fault.column})` : ''}`,
    );
  }
  return read.om;
}
/* a symbol given as cd.name, which a dictionary has */
export function symbolArg(args: Args, name: string, optional = false): OMS | undefined {
  const text = textArg(args, name, optional);
  if (!text) {
    return undefined;
  }
  const [, cd, symbol] = /^([A-Za-z_]\w*)\.([A-Za-z_]\w*)$/.exec(text) ?? [];
  if (!cd || !symbol) {
    throw new Error(`${name} is a symbol written cd.name, as relation1.eq.`);
  }
  if (!carriedIndex().symbol(cd, symbol)) {
    throw new Error(`No dictionary here has the symbol ${text}; find_symbols finds one by a word.`);
  }
  return oms(cd, symbol);
}
/* An argument of the agent that says a place on the sheet. */
export function placeArg(args: Args): { x: number; y: number } | undefined {
  const x = numberArg(args, 'x');
  const y = numberArg(args, 'y');
  if (x === undefined && y === undefined) {
    return undefined;
  }
  if (x === undefined || y === undefined) {
    throw new Error('Give both x and y, or neither.');
  }
  return { x, y };
}

export const symbolSaid = (symbol: SymbolEntry): string => {
  const arity = symbol.arity
    ? symbol.arity.max === undefined
      ? `, ${symbol.arity.min} or more arguments`
      : `, ${symbol.arity.min === symbol.arity.max ? symbol.arity.min : `${symbol.arity.min} to ${symbol.arity.max}`} arguments`
    : '';
  return `${symbol.cd}.${symbol.name} (${symbol.role}${arity}): ${symbol.description.replace(/\s+/g, ' ').trim()}`;
};

/** The sheet in words: each card in reading order with its place, label and marks, each step as Popcorn with its
    relation and reason, the frames, and what is wrong. */
export function describe(doc: Doc): string {
  const read = readSheet(doc, notations());
  if (read.unreadable) {
    return `The file is not well-formed XML: ${read.unreadable.message} (line ${read.unreadable.line}). Change it as text first.`;
  }
  const { sheet } = read;
  if (!sheet.cards.length) {
    return 'The sheet has no cards yet.';
  }
  const lines: string[] = [
    `${sheet.cards.length} card${sheet.cards.length === 1 ? '' : 's'}${read.form === 'objects' ? ' (the file holds formulas with no canvas; the first change writes it as a sheet)' : ''}.`,
  ];
  for (const card of readingOrder(sheet)) {
    const marks = [
      card.label && `label "${card.label}"`,
      card.numbered && 'numbered',
      card.definition && 'definition',
      card.frame && `in frame ${card.frame}`,
      card.from && `branches from step ${card.from}`,
    ].filter(Boolean);
    lines.push('', `Card ${card.id} at (${card.x}, ${card.y})${marks.length ? `, ${marks.join(', ')}` : ''}:`);
    for (const step of card.steps) {
      const { om, relation } = stepMeaning(step, notations());
      const text = popcornOf(om) ?? '(holds what Popcorn cannot write)';
      lines.push(
        `  step ${step.id}: ${relation ? `${relation.cd}.${relation.name} ` : ''}${text}${step.why ? `   [why: ${step.why}]` : ''}`,
      );
    }
  }
  if (sheet.frames.length) {
    lines.push(
      '',
      'Frames:',
      ...sheet.frames.map(
        frame =>
          `- ${frame.id} "${frame.title}" at (${frame.x}, ${frame.y}), ${frame.width} by ${frame.height}${frame.collapsed ? ', collapsed' : ''}`,
      ),
    );
  }
  const findings = findingsOf(doc, carriedIndex());
  if (findings.length) {
    lines.push(
      '',
      'Problems:',
      ...findings.map(finding => `- ${finding.severity}: ${finding.message} (line ${finding.line})`),
    );
  }
  return lines.join('\n');
}

/* the text after a change, and what is said of it: what it made, and the errors now */
export function changed(
  doc: Doc,
  label: string,
  change: (sheet: Sheet, read: SheetRead) => { sheet: Sheet; said: string },
): AgentDone<Doc> {
  const read = readSheet(doc, notations());
  if (read.unreadable) {
    throw new Error(`The file is not well-formed XML (${read.unreadable.message}); change it as text first.`);
  }
  const done = change(read.sheet, read);
  const text = sheetText(read, done.sheet, notations());
  const errors = findingsOf(text, carriedIndex()).filter(finding => finding.severity === 'error');
  const said = errors.length
    ? `${done.said} Problems now: ${errors.map(finding => finding.message).join(' ')}`
    : done.said;
  return { said, document: text, label };
}
export const shown = (om: Om): string => popcornOf(om) ?? 'the formula';
