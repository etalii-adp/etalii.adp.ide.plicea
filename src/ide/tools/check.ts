/* Designer: test suites and validation procedures. */
import { h } from 'preact';
import { draw } from '../../common/dom';
import { act, project } from '../storage';
import type { CheckDocument } from '../types';
import { Check } from './check.tsx';
import { waiting, type Tool } from './shared';

export const checkTool: Tool = (area, item) => {
  const doc = project.content.doc<CheckDocument>(item);
  if (doc === undefined) {
    waiting(area, item);
    return;
  }
  const column = item.kind === 'testsuite' ? 'Case' : item.kind === 'evalset' ? 'Scenario' : 'Rule or step';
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
