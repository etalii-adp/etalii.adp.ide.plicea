/* What the page of the Tool builder looks like: its head, and under it the form at the left and the code of the tool at
   the right. */
import type { VNode } from 'preact';
import { Code } from './code.tsx';
import { copy, icon, trust, version } from './dialogs.tsx';
import { Form } from './form.tsx';
import { Head } from './head.tsx';
import type { BuilderShown } from './page';
import { useBuilder } from './use-builder';
import { viewWith } from './opened';

const dialogs = { copy, version, icon, trust };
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
