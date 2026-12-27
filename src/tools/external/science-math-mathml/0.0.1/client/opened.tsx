/* The designer of a sheet of mathematics in MathML: library-math's designer of sheets with the form of MathML (form.ts)
   and its Toolbox, a card shown as linear text or as its expression tree where it is asked to. */
import { sheetDesigner } from '../../../../libraries/library-math/0.0.1/client/public';
import { linearOf } from '../../../../libraries/library-math/0.0.1/public';
import { treeOf } from '../format/edit';
import { form } from './form';
import { toolboxGroups } from './toolbox.tsx';

/* the tool, drawn with the template of the library */
export const view = sheetDesigner(
  form,
  {
    name: 'mml',
    hint: 'Choose Card in the Toolbox and click here, then type a formula: / makes a fraction, ^ a power, \\ a command by name, and Enter the next step. Or ask the agent to write a derivation.',
    textOf: ({ formula }, view) => (view === 'linear' ? linearOf(formula) : treeOf(formula).join('\n')),
  },
  { groups: toolboxGroups, search: 'Search templates and signs' },
);
