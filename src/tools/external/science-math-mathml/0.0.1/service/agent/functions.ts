/* What the agent can do with a sheet of formulas. */
import type { AgentFunction } from '../../../../../../core/platform/service/agent';
import { CARD, type Doc, booleanArg, cardNamed, changed } from './describe';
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
import { formulas } from './formula-functions';

const cards: ReadonlyArray<AgentFunction<Doc>> = [
  fn(
    'set_card',
    'Sets what a card is called and marked as: a label of its own, numbered in reading order, or a definition (each step defines the name on its left).',
    {
      card: CARD,
      label: {
        type: 'string',
        maxLength: 40,
        description: 'A label of its own, as (A) or Lemma 1; empty to take it away.',
      },
      numbered: { type: 'boolean', description: 'Numbered in reading order where it has no label of its own.' },
      definition: { type: 'boolean', description: 'A card of definitions.' },
    },
    ['card'],
    (doc, args) => {
      const id = textArg(args, 'card');
      const label = typeof args.label === 'string' ? args.label.trim() : undefined;
      if (args.label !== undefined && args.label !== null && typeof args.label !== 'string') {
        throw new Error('label is a text.');
      }
      const numbered = booleanArg(args, 'numbered');
      const definition = booleanArg(args, 'definition');
      return changed(doc, 'Set card', sheet => {
        const card = cardNamed(sheet, id);
        return {
          sheet: withCardMarks(sheet, card.id, {
            ...(label !== undefined ? { label: label || null } : {}),
            ...(numbered !== undefined ? { numbered } : {}),
            ...(definition !== undefined ? { definition } : {}),
          }),
          made: `The card ${card.id} is set.`,
        };
      });
    },
  ),
  fn(
    'move_parts',
    'Moves cards and frames by a distance in pixels; a frame takes its cards along.',
    {
      parts: {
        type: 'array',
        items: { type: 'string' },
        minItems: 1,
        maxItems: 500,
        description: 'Cards and frames, by their ids.',
      },
      dx: { type: 'number', description: 'Across, in pixels, to the right.' },
      dy: { type: 'number', description: 'Down, in pixels.' },
    },
    ['parts', 'dx', 'dy'],
    (doc, args) => {
      const ids = textsArg(args, 'parts');
      const dx = numberArg(args, 'dx') ?? 0;
      const dy = numberArg(args, 'dy') ?? 0;
      return changed(doc, 'Move', sheet => {
        for (const id of ids) {
          if (!cardOf(sheet, id) && !sheet.frames.some(frame => frame.id === id)) {
            throw new Error(`No card or frame has the id "${id}".`);
          }
        }
        return { sheet: moved(sheet, ids, dx, dy), made: `Moved ${ids.length}.` };
      });
    },
  ),
  fn(
    'frame_cards',
    'Puts cards in a titled frame, which moves them together and can be collapsed to its title.',
    {
      cards: {
        type: 'array',
        items: { type: 'string' },
        minItems: 1,
        maxItems: 500,
        description: 'The cards, by their ids.',
      },
      title: {
        type: 'string',
        minLength: 1,
        maxLength: 120,
        description: 'The title of the frame, as Lemma or Proof.',
      },
    },
    ['cards', 'title'],
    (doc, args) => {
      const cards = textsArg(args, 'cards');
      const title = textArg(args, 'title');
      return changed(doc, 'Frame cards', sheet => {
        const ids = cards.map(id => cardNamed(sheet, id).id);
        const made = framed(sheet, ids, title);
        return { sheet: made.sheet, made: `Added the frame ${made.frame}.` };
      });
    },
  ),
  fn(
    'set_frame',
    'Changes a frame: its title, or whether it is collapsed to its title.',
    {
      frame: { type: 'string', description: 'A frame, by its id.' },
      title: { type: 'string', maxLength: 120, description: 'Its new title.' },
      collapsed: { type: 'boolean', description: 'Collapsed to its title, its cards hidden.' },
    },
    ['frame'],
    (doc, args) => {
      const id = textArg(args, 'frame');
      const title = textArg(args, 'title', true);
      const collapsed = booleanArg(args, 'collapsed');
      return changed(doc, 'Set frame', sheet => {
        if (!sheet.frames.some(frame => frame.id === id)) {
          throw new Error(`No frame has the id "${id}".`);
        }
        return {
          sheet: withFrame(sheet, id, {
            ...(title ? { title } : {}),
            ...(collapsed !== undefined ? { collapsed } : {}),
          }),
          made: `The frame ${id} is set.`,
        };
      });
    },
  ),
  fn(
    'remove_parts',
    'Takes cards, steps and frames away: a card whose last step goes goes too; a frame that goes leaves its cards.',
    {
      parts: {
        type: 'array',
        items: { type: 'string' },
        minItems: 1,
        maxItems: 500,
        description: 'Cards, steps and frames, by their ids.',
      },
    },
    ['parts'],
    (doc, args) => {
      const ids = textsArg(args, 'parts');
      return changed(doc, 'Remove', sheet => {
        for (const id of ids) {
          if (!cardOf(sheet, id) && !stepOf(sheet, id) && !sheet.frames.some(frame => frame.id === id)) {
            throw new Error(`Nothing on the sheet has the id "${id}".`);
          }
        }
        return { sheet: removed(sheet, ids), made: `Removed ${ids.join(', ')}.` };
      });
    },
  ),
];

export const functions: ReadonlyArray<AgentFunction<Doc>> = [...formulas, ...cards];
