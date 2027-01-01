/* What an OpenMath sheet offers the agent a person set (src/core/platform/service/agent.ts; etalii.adp spec 122,
   contracts/agent.md): its cards in words, each step as Popcorn (the linear syntax of OpenMath) with its relation and
   reason, its frames, definitions and problems; the symbols of the content dictionaries, found by a word and described;
   and the functions that change it as the designer's keys and menus do (format/sheet.ts, format/edit.ts). A formula is
   given as Popcorn, read and checked here, and what is wrong with it is told back with where. Every other parameter is
   of its own type: a card, a step or a frame by its id, a term by its id or its path, a symbol as cd.name, a place and
   a distance as numbers. Each change answers what it made, by its ids, and what is wrong afterwards. Nothing here reads
   a disk. */
import type { AgentForm } from '../../../../../../core/platform/service/agent';
import { type Doc, describe } from './describe';
import { withMeta } from '../../../../../../core/platform/service/agent-kit';
import { readOpenMath } from '../../../../../libraries/library-math/0.0.1/public';
import { functions } from './functions';
import { meta } from './meta';

export const agent: AgentForm<Doc> = {
  name: 'openmath',
  about:
    'An OpenMath sheet (.omt) holds formulas by their meaning, written in OpenMath: cards placed on a canvas, each a derivation of steps, each step a formula with its relation to the step before and why it follows. Read it with read_sheet first. Formulas are given and shown in Popcorn, the linear syntax of OpenMath ($x for a variable, cd.name for a symbol, f(a, b), binder[$x -> body], and the usual operators). Find the symbol for an idea with find_symbols. Add cards with add_formula, go on with add_step (relation1.eq unless another relation is given) and add_branch; change steps with replace_formula, replace_term, set_step, rename_variable and set_attribution; make_definition takes a term out under a name. Cards, steps, frames and terms are named by their ids as read_sheet shows them.',
  read: source => source,
  write: doc => doc,
  unread: doc => readOpenMath(doc).fault?.message,
  describe,
  functions: withMeta(functions, meta),
};
