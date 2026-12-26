/* What an OpenMath sheet offers the agent a person set (src/core/platform/service/agent.ts; etalii.adp spec 122,
   contracts/agent.md): its cards in words, each step as Popcorn (the linear syntax of OpenMath) with its relation and
   reason, its frames, definitions and problems; the symbols of the content dictionaries, found by a word and described;
   and the functions that change it as the designer's keys and menus do (format/sheet.ts, format/edit.ts). A formula is
   given as Popcorn, read and checked here, and what is wrong with it is told back with where. Every other parameter is
   of its own type: a card, a step or a frame by its id, a term by its id or its path, a symbol as cd.name, a place and
   a distance as numbers. Each change answers what it made, by its ids, and what is wrong afterwards. Nothing here reads
   a disk. */
import type {
  AgentDone,
  AgentForm,
  AgentFunction,
  AgentParameter,
} from '../../../../../../core/platform/service/agent';
import {
  agentFunction as fn,
  numberArg,
  textArg,
  textsArg,
  withMeta,
} from '../../../../../../core/platform/service/agent-kit';
import {
  addBranch,
  addCard,
  addStep,
  besideAll,
  cardOf,
  framed,
  moved,
  oms,
  readingOrder,
  removed,
  stepOf,
  withCardMarks,
  withFormula,
  withFrame,
  withWhy,
  type Notations,
  type OMS,
  type Om,
  type Sheet,
} from '../../../../../libraries/library-math/0.0.1/public';
import { carriedIndex, searched, type SymbolEntry } from '../../format/dictionaries';
import {
  attributed,
  madeDefinition,
  putBack,
  renamedVariable,
  replacedTerm,
  stepNamed,
  stepRow,
  withMeaning,
} from '../../format/edit';
import { findingsOf } from '../../format/findings';
import { notationsOf } from '../../format/notations';
import { popcornOf, readPopcorn } from '../../format/popcorn';
import { readSheet, sheetText, stepMeaning, type SheetRead } from '../../format/sheet';
import { meta } from './meta';
import { present } from '../../../../../../core/platform/present';

type Doc = string;
type Args = Readonly<Record<string, unknown>>;

/* the parameters several functions share */
const POPCORN: AgentParameter = {
  type: 'string',
  minLength: 1,
  maxLength: 4000,
  description:
    'A formula in Popcorn, the linear syntax of OpenMath: variables $x, symbols cd.name (arith1.plus), application f(a, b), binding binder[$x -> body] (fns1.lambda[$x -> $x ^ 2]), operators + - * / ^ = != < <= > >= and or ==> <=> := .. // , unary -, lists [a, b], sets {a, b}, numbers 2 and 1.5, strings "text", a reference #id and an id after a term as ($x + 1):t1.',
};
const STEP: AgentParameter = { type: 'string', minLength: 1, description: 'A step, by its id as read_sheet lists it.' };
const TERM: AgentParameter = {
  type: 'string',
  minLength: 1,
  description:
    'A term of the step: by its id (read_sheet shows ids after a colon, as :t1), or by its path of positions from 0 separated by dots, as read_sheet lists the terms (in an application 0 is its symbol and 1 its first argument).',
};
const RELATION: AgentParameter = {
  type: 'string',
  description:
    'The relation of the step to the one before, as a symbol cd.name: relation1.eq (=, the default), relation1.leq, relation1.lt, relation1.approx, logic1.implies, logic1.equivalent and so on.',
};
const WHY: AgentParameter = {
  type: 'string',
  maxLength: 400,
  description: 'Why the step follows, in a few words; a label as (1) names the card it refers to.',
};
const CARDS: AgentParameter = {
  type: 'array',
  items: { type: 'string' },
  minItems: 1,
  maxItems: 500,
  description: 'Cards, by their ids as read_sheet lists them.',
};

/* the notation of the carried dictionaries, made once */
let kept: Notations | undefined;
const notations = (): Notations => (kept ??= notationsOf());

/* a formula given as Popcorn, or what is wrong with it */
function formulaArg(args: Args, name: string): Om {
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
function symbolArg(args: Args, name: string, optional = false): OMS | undefined {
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
function placeArg(args: Args): { x: number; y: number } | undefined {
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

const symbolSaid = (symbol: SymbolEntry): string => {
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
function changed(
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
const shown = (om: Om): string => popcornOf(om) ?? 'the formula';

export const functions: ReadonlyArray<AgentFunction<Doc>> = [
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
  fn(
    'rename_variable',
    'Renames a variable everywhere in a step, bound or free.',
    {
      step: STEP,
      from: { type: 'string', minLength: 1, description: 'The variable as it is named now, without $.' },
      to: { type: 'string', minLength: 1, maxLength: 40, description: 'Its new name, without $.' },
    },
    ['step', 'from', 'to'],
    (doc, args) => {
      const step = textArg(args, 'step');
      const from = textArg(args, 'from').replace(/^\$/, '');
      const to = textArg(args, 'to').replace(/^\$/, '');
      return changed(doc, 'Rename variable', sheet => ({
        sheet: renamedVariable(sheet, step, from, to, notations()),
        said: `Renamed ${from} to ${to} in step ${step}.`,
      }));
    },
  ),
  fn(
    'set_attribution',
    'Sets an attribution on a term of a step, as its type, or takes it away where no value is given.',
    {
      step: STEP,
      term: TERM,
      key: { type: 'string', minLength: 1, description: 'The key, a symbol cd.name of role attribution, as sts.type.' },
      popcorn: { ...POPCORN, description: `Its value. ${POPCORN.description}`, minLength: 0 },
    },
    ['step', 'term', 'key'],
    (doc, args) => {
      const step = textArg(args, 'step');
      const term = textArg(args, 'term');
      const key = present(symbolArg(args, 'key'), "symbolArg(args, 'key')");
      const value = textArg(args, 'popcorn', true) ? formulaArg(args, 'popcorn') : undefined;
      return changed(doc, 'Set attribution', sheet => ({
        sheet: attributed(sheet, step, term, key, value, notations()),
        said: value ? `Attributed ${key.cd}.${key.name} -> ${shown(value)}.` : `Took ${key.cd}.${key.name} away.`,
      }));
    },
  ),
  fn(
    'move_cards',
    'Moves cards (and frames, with the cards in them) by a distance.',
    {
      cards: { ...CARDS, description: 'Cards or frames, by their ids.' },
      dx: { type: 'number', description: 'How far across, in pixels; right is positive.' },
      dy: { type: 'number', description: 'How far down, in pixels; down is positive.' },
    },
    ['cards', 'dx', 'dy'],
    (doc, args) => {
      const ids = textsArg(args, 'cards');
      const dx = numberArg(args, 'dx') ?? 0;
      const dy = numberArg(args, 'dy') ?? 0;
      return changed(doc, 'Move cards', sheet => {
        const unknown = ids.filter(id => !cardOf(sheet, id) && !sheet.frames.some(frame => frame.id === id));
        if (unknown.length) {
          throw new Error(`No card or frame has the id ${unknown.join(', ')}.`);
        }
        return { sheet: moved(sheet, ids, dx, dy), said: `Moved ${ids.join(', ')}.` };
      });
    },
  ),
  fn(
    'set_card',
    'Sets what a card is called and marked as: a label of its own, numbered in reading order, or a card of definitions.',
    {
      card: { type: 'string', minLength: 1, description: 'A card, by its id as read_sheet lists it.' },
      label: { type: 'string', maxLength: 120, description: 'A label of its own, as (A); empty to take it away.' },
      numbered: { type: 'boolean', description: 'Numbered in reading order where it has no label of its own.' },
      definition: { type: 'boolean', description: 'A card of definitions.' },
    },
    ['card'],
    (doc, args) => {
      const id = textArg(args, 'card');
      const { label, numbered, definition } = args;
      const marks = {
        ...(typeof label === 'string' ? { label: label.trim() || null } : {}),
        ...(typeof numbered === 'boolean' ? { numbered } : {}),
        ...(typeof definition === 'boolean' ? { definition } : {}),
      };
      if (!Object.keys(marks).length) {
        throw new Error('Say what to set: label, numbered or definition.');
      }
      return changed(doc, 'Set card', sheet => {
        if (!cardOf(sheet, id)) {
          throw new Error(`No card has the id "${id}".`);
        }
        return { sheet: withCardMarks(sheet, id, marks), said: `Card ${id} is set.` };
      });
    },
  ),
  fn(
    'set_frame',
    'Changes a frame: its title, its size, or whether it is collapsed to its title.',
    {
      frame: { type: 'string', minLength: 1, description: 'A frame, by its id as read_sheet lists it.' },
      title: { type: 'string', maxLength: 120, description: 'Its new title.' },
      collapsed: { type: 'boolean', description: 'Collapsed to its title, its cards hidden.' },
      width: { type: 'number', minimum: 80, description: 'How wide it is, in pixels.' },
      height: { type: 'number', minimum: 48, description: 'How high it is, in pixels.' },
    },
    ['frame'],
    (doc, args) => {
      const id = textArg(args, 'frame');
      const title = textArg(args, 'title', true);
      const [width, height] = [numberArg(args, 'width'), numberArg(args, 'height')];
      const change = {
        ...(title ? { title } : {}),
        ...(typeof args.collapsed === 'boolean' ? { collapsed: args.collapsed } : {}),
        ...(width === undefined ? {} : { width }),
        ...(height === undefined ? {} : { height }),
      };
      if (!Object.keys(change).length) {
        throw new Error('Say what to change: title, collapsed, width or height.');
      }
      return changed(doc, 'Set frame', sheet => {
        if (!sheet.frames.some(frame => frame.id === id)) {
          throw new Error(`No frame has the id "${id}".`);
        }
        return { sheet: withFrame(sheet, id, change), said: `Frame ${id} is set.` };
      });
    },
  ),
  fn(
    'frame_cards',
    'Puts a titled frame around cards, as a section of the sheet.',
    { cards: CARDS, title: { type: 'string', minLength: 1, maxLength: 120, description: 'The title of the frame.' } },
    ['cards', 'title'],
    (doc, args) => {
      const ids = textsArg(args, 'cards');
      const title = textArg(args, 'title');
      return changed(doc, 'Frame cards', sheet => {
        const unknown = ids.filter(id => !cardOf(sheet, id));
        if (unknown.length) {
          throw new Error(`No card has the id ${unknown.join(', ')}.`);
        }
        const made = framed(sheet, ids, title);
        return { sheet: made.sheet, said: `Framed ${ids.join(', ')} in ${made.frame} "${title}".` };
      });
    },
  ),
  fn(
    'remove',
    'Removes cards, steps or frames; a card whose last step goes, goes, and a frame that goes leaves its cards.',
    {
      ids: {
        type: 'array',
        items: { type: 'string' },
        minItems: 1,
        maxItems: 500,
        description: 'Cards, steps or frames, by their ids.',
      },
    },
    ['ids'],
    (doc, args) => {
      const ids = textsArg(args, 'ids');
      return changed(doc, 'Remove', sheet => {
        const unknown = ids.filter(
          id => !cardOf(sheet, id) && !stepOf(sheet, id) && !sheet.frames.some(frame => frame.id === id),
        );
        if (unknown.length) {
          throw new Error(`Nothing has the id ${unknown.join(', ')}.`);
        }
        return { sheet: removed(sheet, ids), said: `Removed ${ids.join(', ')}.` };
      });
    },
  ),
];

export const agent: AgentForm<Doc> = {
  name: 'openmath',
  about:
    'An OpenMath sheet (.omt) holds formulas by their meaning, written in OpenMath: cards placed on a canvas, each a derivation of steps, each step a formula with its relation to the step before and why it follows. Read it with read_sheet first. Formulas are given and shown in Popcorn, the linear syntax of OpenMath ($x for a variable, cd.name for a symbol, f(a, b), binder[$x -> body], and the usual operators). Find the symbol for an idea with find_symbols. Add cards with add_formula, go on with add_step (relation1.eq unless another relation is given) and add_branch; change steps with replace_formula, replace_term, set_step, rename_variable and set_attribution; make_definition takes a term out under a name. Cards, steps, frames and terms are named by their ids as read_sheet shows them.',
  read: source => source,
  write: doc => doc,
  describe,
  functions: withMeta(functions, meta),
};
