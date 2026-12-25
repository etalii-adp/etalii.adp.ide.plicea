/* The notice a page shows when the storage does not answer while the page starts. */
import type { VNode } from 'preact';
import { alertdialog } from './away-shared';

export const Away = ({ why, again, itself }: { why: string; again: () => void; itself?: boolean }): VNode => (
  <div class="veil">
    <form
      class="dlg"
      role={alertdialog}
      aria-labelledby="away-t"
      onSubmit={event => {
        event.preventDefault();
        again();
      }}
    >
      <h2 id="away-t">No connection to the storage</h2>
      <p style="margin:0;color:var(--muted)">
        {why} What this page shows is kept there, so there is nothing to show yet.
        {itself ? ' The page keeps trying for a few minutes, and opens by itself once it can.' : ''}
      </p>
      <div class="acts">
        <button type="submit" class="btn pri">
          Try Again
        </button>
      </div>
    </form>
  </div>
);
