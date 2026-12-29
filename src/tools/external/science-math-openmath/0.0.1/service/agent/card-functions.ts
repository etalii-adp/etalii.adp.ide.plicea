/* The functions of the agent for the names, the cards and the frames of an OpenMath sheet. */
import type { AgentFunction } from '../../../../../../core/platform/service/agent';
import { CARDS, type Doc, POPCORN, STEP, TERM, changed, formulaArg, notations, shown, symbolArg } from './describe';
import { agentFunction as fn, numberArg, textArg, textsArg } from '../../../../../../core/platform/service/agent-kit';
import {
  cardOf,
  framed,
  moved,
  removed,
  stepOf,
  withCardMarks,
  withFrame,
} from '../../../../../libraries/library-math/0.0.1/public';
import { attributed, renamedVariable } from '../../format/edit';
import { present } from '../../../../../../core/platform/present';

/** The functions of the agent for the names, the cards and the frames of an OpenMath sheet. */
export const cardFunctions: ReadonlyArray<AgentFunction<Doc>> = [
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
    'remove_parts',
    'Removes cards, steps or frames; a card whose last step goes, goes, and a frame that goes leaves its cards.',
    {
      parts: {
        type: 'array',
        items: { type: 'string' },
        minItems: 1,
        maxItems: 500,
        description: 'Cards, steps or frames, by their ids.',
      },
    },
    ['parts'],
    (doc, args) => {
      const ids = textsArg(args, 'parts');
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
