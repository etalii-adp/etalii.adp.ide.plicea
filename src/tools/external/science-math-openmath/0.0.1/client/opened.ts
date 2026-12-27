/* The designer of a sheet of mathematics by its meaning, in OpenMath: library-math's designer of sheets with the form of
   OpenMath (form.ts) and its Toolbox, a card shown as Popcorn or as its OpenMath where it is asked to. */
import { sheetDesigner } from '../../../../libraries/library-math/0.0.1/client/public';
import { omXml } from '../../../../libraries/library-math/0.0.1/public';
import { stepMeaning } from '../format/sheet';
import { form } from './form';
import { notationsNow } from './shared';
import { popcornOfStep } from './step-rows';
import { toolboxGroups } from './toolbox.tsx';

/* the tool, drawn with the template of the library */
export const view = sheetDesigner(
  form,
  {
    name: 'omt',
    hint: 'Choose Card in the Toolbox and click here, then type a formula: / makes a fraction, ^ a power, \\ a symbol of the content dictionaries by name, and Enter the next step. Or ask the agent to write a derivation.',
    textOf: (step, view) =>
      view === 'popcorn'
        ? (popcornOfStep(step) ?? '')
        : omXml(stepMeaning(step, notationsNow()).om, { indent: '', step: '  ', eol: '\n' }),
  },
  { groups: toolboxGroups, search: 'Search symbols of the content dictionaries' },
);
