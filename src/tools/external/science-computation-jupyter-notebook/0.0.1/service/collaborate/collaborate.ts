/* How a Jupyter notebook is shared by a collaboration (spec 102; etalii.adp spec 123, FR-056): as every text document is
   shared (src/tools/base/collaborate/0.0.1/service/text.ts), so that what one person changes reaches the others as the splice of
   the notebook's JSON it is, and two people typing in different cells both land. Nothing here reads a disk, draws, or
   knows a network. */
import type { Sharing } from '../../../../../ide/ide-collaboration/0.0.1/public';

export const form: Sharing = kit =>
  kit.textForm(
    'science-computation-jupyter-notebook',
    'adp/science-computation-jupyter-notebook@0.0.1',
    'Jupyter notebook',
  );
