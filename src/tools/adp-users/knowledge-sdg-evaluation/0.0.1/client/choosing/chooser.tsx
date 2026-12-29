/* Asks which document an evaluation is about: one of the project, or one from the computer, chosen or dropped here. */
import type { VNode } from 'preact';
import type { Item, ToolHost } from '../../../../../../core/client/portal/tool/kit';
import { ico } from '../../../../../ide/ide-symbols/0.0.1/client/public';
import { useChooser } from './use-chooser';

export const Chooser = ({
  host,
  item,
  set,
  leave,
  refused,
}: {
  host: ToolHost;
  item: Item;
  set: (path: string) => void;
  leave?: (() => void) | undefined;
  refused?: string | undefined;
}): VNode => {
  const { files, busy, over, add, dragged, away, dropped } = useChooser(host, item, set);
  return (
    <div class={`sdg-choose${over ? ' over' : ''}`} onDragOver={dragged} onDragLeave={away} onDrop={dropped}>
      <div class="sdg-choose-in">
        <h2>Which document is evaluated?</h2>
        {refused ? <p class="sdg-why">{refused}</p> : ''}
        <p>
          A document in Markdown, HTML or PDF. Add one from this computer, or drop it here: it is copied beside this
          evaluation, and is never changed.
        </p>
        <label class={`btn pri sdg-add${busy ? ' busy' : ''}`}>
          {busy ? 'Adding the document' : 'Add From This Computer'}
          <input
            type="file"
            accept=".md,.markdown,.html,.htm,.pdf,text/markdown,text/html,application/pdf"
            disabled={busy}
            onChange={event => void add(event.currentTarget.files?.[0])}
          />
        </label>
        {files?.length ? (
          <>
            <p>Or evaluate one the project has already:</p>
            <ul class="sdg-files">
              {files.map(path => (
                <li key={path}>
                  <button
                    type="button"
                    class="btn"
                    title={path}
                    onClick={() => {
                      set(path);
                    }}
                  >
                    {ico(path.toLowerCase().endsWith('.pdf') ? 'pdf' : 'doc')}
                    <span>{path}</span>
                  </button>
                </li>
              ))}
            </ul>
          </>
        ) : (
          ''
        )}
        {leave ? (
          <button type="button" class="btn" onClick={leave}>
            Cancel
          </button>
        ) : (
          ''
        )}
      </div>
    </div>
  );
};
