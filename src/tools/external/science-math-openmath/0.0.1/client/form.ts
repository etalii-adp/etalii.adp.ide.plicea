/* Designer: a sheet of mathematics by its meaning, in OpenMath (Peter, 2026-12-19; etalii.adp spec 122). Its cards lie
   on an infinite canvas (library-math's sheetDesigner, which does all a sheet of either form does), each a chain of steps aligned on their
   relation sign, and its formulas are typed as they are written on paper, with the keys of the MathML designer (spec
   121), and read into what they mean as they are typed (library-math's notation.ts, with the notation of the content
   dictionaries in format/notations.ts):

   - a click in a formula puts the caret there; typing builds it in two dimensions: / makes a fraction of what is before
     it, ^ and _ scripts, ( [ { | fences that close themselves, \ a symbol of the dictionaries by name (\gcd, \forall,
     \int) or a command of the library, a word as sin or sqrt turns into its function, and Tab goes to the next empty
     place;
   - Enter adds the next step of the chain, starting with the relation of the step before; Shift+Enter starts a branch
     from the step; Ctrl+Enter a new card under the card; the arrows and Tab move from step to step at the ends;
     Escape stops typing;
   - with Select, a click on the edge of a card selects it, Shift adds, a frame selects the cards it touches, a drag
     moves what is selected; with Card a click on the plane puts a new card there; Alt+arrows go to the nearest card,
     Ctrl+arrows nudge the cards selected;
   - the Toolbox puts a symbol of a dictionary at the caret, with its empty places; the Properties say what a part of a
     formula means and change what is selected; a right click opens its menu (steps, branches, definitions, frames,
     copies as Popcorn, OpenMath, its JSON, Content MathML and LaTeX, Link, Collaborate), and what is wrong is listed in
     the Problems and underlined.

   Typing in one place is one step of Undo until the caret leaves the step or rests; every change is made in the text
   of the file by splices of its cards (format/sheet.ts), so the file stays OpenMath any other program reads, and two
   people who share it change it together as text (spec 102).

   This says what is OpenMath's own of it: how a file is read and written, the symbols a \ typed completes to, the texts
   a formula is copied, pasted and shown as, the definitions made of a part of a formula and put back, and what the
   Properties say of a step (step-rows.ts) and of a part of its formula (properties.ts). */
import type { SheetForm } from '../../../../libraries/library-math/0.0.1/client/public';
import {
  type Item,
  inserted,
  linearOf,
  meaningOf,
  sameOm,
  unwritten,
} from '../../../../libraries/library-math/0.0.1/public';
import { newEmptyFile } from '../disk/starter';
import { formulaFrom } from '../format/edit';
import { popcornOf } from '../format/popcorn-of';
import { itemSheet } from './properties';
import { editedSheet, notationsNow, readOf } from './shared';
import { stepEntries } from './step-entries';
import { popcornOfStep, stepRows } from './step-rows';
import { WAYS, commandsOf, itemsOfSymbol, symbolOfEntry } from './toolbox';

const itemsOfEntry = (entry: string | undefined): Item[] | undefined => {
  const symbol = symbolOfEntry(entry);
  return symbol && itemsOfSymbol(symbol, notationsNow());
};

/** The form of a sheet in OpenMath. */
export const form: SheetForm = {
  read: text => {
    const { findings, read } = readOf(text);
    return { sheet: read.sheet, writable: !read.unreadable, findings };
  },
  edited: editedSheet,
  newFile: newEmptyFile,
  commands: () => commandsOf(notationsNow()),
  withEntry: (state, entry) => {
    const items = itemsOfEntry(entry);
    return items && inserted(state, items);
  },
  itemsOfEntry,
  /* two formulas are the same where they mean the same, whatever their layout */
  same: (one, other) =>
    sameOm(unwritten(meaningOf(one, notationsNow()).om), unwritten(meaningOf(other, notationsNow()).om)),
  textOf: items => popcornOf(meaningOf(items, notationsNow()).om) ?? linearOf(items),
  itemsOf: text => formulaFrom(text, notationsNow()),
  ways: WAYS,
  views: [
    { id: 'popcorn', label: 'Popcorn', icon: 'text-label' },
    { id: 'openmath', label: 'OpenMath', icon: 'code' },
  ],
  entries: stepEntries,
  properties: { textOf: popcornOfStep, untitled: 'Step', rows: stepRows, itemSheet },
};
