/* Designer: what is checked row by row, as a test suite, an evaluation set and a validation procedure are. The tool of
   each says what a row of it holds, which the first column is called by. */
import { h } from 'preact';
import { draw } from '../../common/dom';
import { act, project } from '../storage';
import type { CheckDocument } from '../types';
import { Check } from './check.tsx';
import { waiting, type Tool } from './shared';

export const checkTool =
  (column: string): Tool =>
  (area, item) => {
    const doc = project.content.doc<CheckDocument>(item);
    if (doc === undefined) {
      waiting(area, item);
      return;
    }
    draw(
      area,
      h(Check, {
        key: item.id,
        item,
        doc,
        column,
        run: () => {
          void act(project.status.run(item));
        },
      }),
    );
  };
