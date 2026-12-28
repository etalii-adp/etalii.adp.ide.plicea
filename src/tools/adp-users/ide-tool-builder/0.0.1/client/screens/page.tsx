/* What the page of the Tool builder looks like: its head, and under it the form at the left and the code of the tool at
   the right. */
import type { VNode } from 'preact';
import { Code } from './code.tsx';
import { Form } from './form.tsx';
import { Head } from './head.tsx';
import type { BuilderShown } from './page';
import { useBuilder } from '../use-builder';
import { viewWith } from '../opened';
import { dialogs } from '../dialogs';

export const ToolBuilder = (shown: BuilderShown): VNode => {
  const p = useBuilder(shown, dialogs);
  return (
    <div class="tool tool-builder">
      <Head p={p} />
      <div class="tool-builder-parts">
        <Form p={p} />
        <Code p={p} />
      </div>
    </div>
  );
};
export const view = viewWith({ View: ToolBuilder });
