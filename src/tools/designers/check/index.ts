/* The designer of what is checked row by row, as a test suite, an evaluation set and a validation procedure are: a
   building block a tool shows its items in (etalii.adp spec 110, FR-024), which reaches the page through the tool
   contract alone. The tool says what a row of it holds, which the first column is called by. */
import { h } from 'preact';
import { host } from '../../../client/common/tool/host';
import { draw, type Tool } from '../../../client/common/tool/kit';
import type { CheckDocument } from './document';
import { Check } from './check.tsx';

/* the designer of what is checked row by row, as a tool's view; column is what a row is called */
export const check =
  ({ column }: { column: string }): Tool =>
  (area, item) => {
    const doc = host.stores.doc<CheckDocument>(item);
    if (doc === undefined) {
      host.documents.waiting(area, item);
      return;
    }
    draw(
      area,
      h(Check, {
        key: item.id,
        doc,
        column,
        run: () => void host.stores.run(item),
      }),
    );
  };
export type * from './document';
