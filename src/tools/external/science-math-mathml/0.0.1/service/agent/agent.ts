/* What a sheet of mathematics offers the agent a person set (src/core/platform/service/agent.ts; etalii.adp spec 121,
   FR-045 to FR-047): its cards, chains, steps, branches, frames, folds and labels in words, each formula as linear
   text, as MathML or as its tree, what is wrong in it, and the functions that change it as the keys, the Toolbox, the
   Properties and the context menus of the designer do, through the same changes (library-math's sheet.ts and
   format/edit.ts): cards, steps, branches and justifications added, replaced and taken away, a part of a formula
   replaced by its path in the tree, a property set, a term folded and unfolded, cards labeled, numbered, marked as
   definitions, moved and framed. A formula is given as linear text (LaTeX, as \frac{a}{b} or x^2) or as MathML. Every
   parameter is of its own type: a card, a step and a frame by their ids, a path as whole numbers, flags as true or
   false. Nothing here reads a disk. */
import type { AgentForm } from '../../../../../../core/platform/service/agent';
import { type Doc, describe } from './describe';
import { withMeta } from '../../../../../../core/platform/service/agent-kit';
import { functions } from './functions';
import { readMml } from '../../format/read';
import { meta } from './meta';

export const agent: AgentForm<Doc> = {
  name: 'mathml',
  about:
    'A sheet of mathematics is a file of MathML (.mml) holding cards placed on a canvas. Each card is a chain of steps aligned on their relation sign (=, <, ≤, ⇒ …), and a step may carry a justification ("subtract 6", "by (2)"). A card may branch from a step of another, be labeled or numbered in reading order, be a card of definitions, and be put in a titled frame. Read it with read_sheet first. Write formulas as linear text, a subset of LaTeX (x^2, \\frac{a}{b}, \\sqrt{x}, \\sum_{i=1}^{n}, \\int_0^1, \\begin{pmatrix}…\\end{pmatrix}), or as MathML. Derive a result one step at a time with add_step, each with its justification; start a case analysis with add_branch. Change a part of a formula with replace_term by its path, which read_formula with as "tree" lists. Places are in pixels, y downwards. Nothing here computes: you derive the steps yourself.',
  read: source => source,
  write: doc => doc,
  unread: doc => {
    const { form, findings } = readMml(doc);
    return form === 'fault' ? findings[0]?.message : undefined;
  },
  describe,
  functions: withMeta(functions, meta),
};
