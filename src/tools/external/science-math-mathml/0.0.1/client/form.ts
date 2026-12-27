/* Designer: a sheet of mathematics in MathML (Peter, 2026-12-19; etalii.adp spec 121). Its cards lie on an infinite
   canvas (library-math's sheetDesigner, which does all a sheet of either form does), each a chain of steps aligned on their relation sign, and
   its formulas are typed as they are written on paper, after the editors mathematicians use (MathQuill, MathLive,
   Word's UnicodeMath, LyX, TeXmacs; research R2, R3 in etalii.adp spec 121):

   - a click in a formula puts the caret there; typing builds it in two dimensions: / makes a fraction of what is before
     it, ^ and _ scripts, ( [ { | fences that close themselves, \ a command by name (\alpha, \sum, \matrix), a word
     as sin or sqrt turns into its function, <= != -> into their signs, and Tab goes to the next empty place
     (library-math's keys.ts);
   - Enter adds the next step of the chain, starting with the relation of the step before; Shift+Enter starts a branch
     from the step; Ctrl+Enter a new card under the card; the arrows and Tab move from step to step at the ends;
     Escape stops typing;
   - with Select, a click on the edge of a card selects it, Shift adds, a frame selects the cards it touches, a drag
     moves what is selected; with Card a click on the plane puts a new card there; Alt+arrows go to the nearest card,
     Ctrl+arrows nudge the cards selected;
   - the Toolbox puts a template or a sign at the caret, the Properties change what is selected, a right click opens
     its menu (steps, branches, labels, definitions, frames, folds, copies as LaTeX and MathML, Link, Collaborate), and
     what is wrong is listed in the Problems and underlined.

   Typing in one place is one step of Undo until the caret leaves the step or rests; every change is made in the text
   of the file by splices of the rows of its cards (format/write.ts), so the file stays MathML any other program reads,
   and two people who share it change it together as text (spec 102).

   This says what is MathML's own of it: how a file is read and written, the commands a \ typed completes to, the texts
   a formula is copied, pasted and shown as, and what the Properties say of a step (a line of linear text, which is read
   back into the formula, its justification and its MathML) and of an item (item-sheet.ts). */
import type { SheetForm } from '../../../../libraries/library-math/0.0.1/client/public';
import {
  COMMANDS,
  editingOf,
  itemXml,
  linearOf,
  made,
  rowItemsXml,
  withFormula,
  withWhy,
} from '../../../../libraries/library-math/0.0.1/public';
import { typed } from '../../../../../core/client/common/tool/kit';
import { newEmptyFile } from '../disk/starter';
import { formulaFrom } from '../format/edit';
import { itemSheet } from './item-sheet';
import { editedSheet, readOf } from './shared';
import { WAYS, commandOfEntry } from './toolbox';

/* how a step is copied */
const entries: SheetForm['entries'] = ({ copy, step: { formula } }) => [
  '-',
  {
    label: 'Copy as LaTeX',
    icon: 'copy',
    action: () => {
      copy(linearOf(formula), linearOf(formula));
    },
  },
  {
    label: 'Copy as MathML',
    icon: 'code',
    action: () => {
      copy(`<math xmlns="http://www.w3.org/1998/Math/MathML">${formula.map(itemXml).join('')}</math>`, 'the MathML');
    },
  },
];

/* what the Properties say of a step */
const properties: SheetForm['properties'] = {
  textOf: ({ formula }) => linearOf(formula) || undefined,
  untitled: 'Empty step',
  rows: ({ formula, id, why }, run, locked) => [
    [
      'Linear text',
      typed(
        linearOf(formula),
        value => {
          run(now => withFormula(now, id, formulaFrom(value)));
        },
        locked,
        true,
      ),
    ],
    [
      'Justification',
      typed(
        why ?? '',
        value => {
          run(now => withWhy(now, id, value));
        },
        locked,
        true,
      ),
    ],
    ['MathML', formula.map(itemXml).join('') || '–'],
  ],
  itemSheet,
};

/** The form of a sheet in MathML. */
export const form: SheetForm = {
  read: text => {
    const { findings, read } = readOf(text);
    return { sheet: read.sheet, writable: read.form !== 'fault', findings };
  },
  edited: editedSheet,
  newFile: newEmptyFile,
  commands: () => COMMANDS,
  withEntry: (state, entry) => {
    const command = commandOfEntry(entry);
    return command && made(state, command);
  },
  itemsOfEntry: entry => {
    const command = commandOfEntry(entry);
    return command && made(editingOf([]), command).row;
  },
  same: (one, other) => rowItemsXml(one) === rowItemsXml(other),
  textOf: linearOf,
  itemsOf: formulaFrom,
  ways: WAYS,
  views: [
    { id: 'linear', label: 'Linear Text', icon: 'text-label' },
    { id: 'tree', label: 'Expression Tree', icon: 'graph' },
  ],
  entries,
  properties,
};
