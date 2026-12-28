/* The line of the kernel at the head of a notebook (etalii.adp spec 123, FR-038 and FR-047): Run All, Interrupt and
   Restart as its menu has them, and the kernel with what it does now. */
import type { VNode } from 'preact';
import type { MenuEntry } from '../../../../../../core/client/portal/tool/kit';
import { ico } from '../../../../../ide/ide-symbols/0.0.1/client/public';
import { type RunState, STATUS_SAID } from './running';
import { runEntry } from './run-bar';

/** The buttons and the status of the kernel. */
export const RunBar = ({
  running,
  runActions,
  pickKernel,
  locked,
}: {
  running: RunState;
  runActions: () => MenuEntry[];
  pickKernel: (x: number, y: number) => void;
  locked: boolean;
}): VNode => (
  <span class="jn-run">
    <button
      type="button"
      class="jn-run-button"
      title="Run all cells"
      aria-label="Run All Cells"
      disabled={locked}
      onClick={() => {
        runEntry(runActions(), 'Run All Cells');
      }}
    >
      {ico('play')}
    </button>
    <button
      type="button"
      class="jn-run-button"
      title="Interrupt the kernel"
      aria-label="Interrupt Kernel"
      disabled={running.status !== 'busy' && !running.waiting.length}
      onClick={() => {
        runEntry(runActions(), 'Interrupt Kernel');
      }}
    >
      {ico('stop')}
    </button>
    <button
      type="button"
      class="jn-run-button"
      title="Restart the kernel"
      aria-label="Restart Kernel"
      disabled={running.status === 'none' || running.status === 'dead'}
      onClick={() => {
        runEntry(runActions(), 'Restart Kernel');
      }}
    >
      {ico('reload')}
    </button>
    <button
      type="button"
      aria-label="Change Kernel"
      onClick={event => {
        const box = event.currentTarget.getBoundingClientRect();
        pickKernel(box.left, box.bottom);
      }}
      class={'jn-status jn-status-' + running.status}
      data-status={running.status}
      title={
        running.status === 'none'
          ? 'Outputs show as the notebook keeps them; nothing runs until you run a cell. Choose the kernel here'
          : `${running.spec.display}: ${STATUS_SAID[running.status]}`
      }
    >
      <span class="jn-status-dot" />
      {running.spec.display} · {STATUS_SAID[running.status]}
    </button>
  </span>
);
