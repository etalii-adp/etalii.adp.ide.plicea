/* The page a new designer starts with: what its form works out, what it looks like, and its styles. */
export const VIEW = `/* What the page of @NAME@ works out: how it shows, what the Toolbox offers, and what the Properties say of an entry. */
import type { VNode } from @'preact';
import { removes, toolBy, typed, type Shown, type Tool } from @'../../../../../core/client/portal/tool/kit';
import { emptyDocument, type ToolDocument } from @'../document';
import { addEntry, removeEntry, setEntry } from @'../format/edits';

export const viewWith = ({ View }: { View: (shown: Shown<ToolDocument>) => VNode }): Tool =>
  toolBy(host =>
    host.shell.editor<ToolDocument>({
      View,
      empty: emptyDocument,
      offers: [{ title: @Q_NAME@, entries: [{ id: 'entry', label: 'Entry', icon: '@ICON@', colour: '@COLOUR@' }] }],
      /* what the Toolbox adds; the id it answers is the entry that is chosen then */
      add: doc => addEntry(doc, 'New entry').id,
      selection: {
        all: doc => doc.entries.map(one => one.id),
        remove: (doc, elements) => {
          elements.forEach(id => {
            removeEntry(doc, id);
          });
        },
      },
      /* what the Properties show of the entry that is chosen */
      sheet: (doc, element, { change, locked }) => {
        const entry = doc.entries.find(one => one.id === element);
        return entry
          ? {
              icon: '@ICON@',
              title: entry.name,
              subtitle: 'Entry',
              groups: [
                [
                  'Entry',
                  [
                    [
                      'Name',
                      typed(
                        entry.name,
                        name =>
                          void change(now => {
                            setEntry(now, entry.id, { name });
                          }),
                        locked,
                      ),
                    ],
                    [
                      'About',
                      typed(
                        entry.about ?? '',
                        about =>
                          void change(now => {
                            setEntry(now, entry.id, { about });
                          }),
                        locked,
                        true,
                      ),
                    ],
                  ],
                ],
                removes(
                  'entry',
                  () =>
                    void change(now => {
                      removeEntry(now, entry.id);
                    }, ''),
                  locked,
                ),
              ],
            }
          : null;
      },
    }),
  );
`;

export const TEMPLATE = `/* What the page of @NAME@ looks like. What it works out is in opened.ts. */
import type { VNode } from @'preact';
import type { Shown } from @'../../../../../core/client/portal/tool/kit';
import type { ToolDocument } from @'../document';
import { addEntry } from @'../format/edits';
import { viewWith } from @'./opened';

export const View = ({ doc, picked, pick, change, locked }: Shown<ToolDocument>): VNode => (
  <div class="tool @TOOL@">
    <div class="@TOOL@-page">
      {doc?.entries.map(entry => (
        <button
          key={entry.id}
          type="button"
          class={'@TOOL@-entry' + (picked === entry.id ? ' on' : '')}
          aria-pressed={picked === entry.id}
          onClick={() => {
            pick(entry.id);
          }}
        >
          <b>{entry.name}</b>
          {entry.about ? <span>{entry.about}</span> : null}
        </button>
      ))}
      {doc?.entries.length ? null : <p class="@TOOL@-none">There is nothing here yet.</p>}
      <button
        type="button"
        class="btn"
        disabled={locked}
        onClick={() =>
          void change(now => {
            addEntry(now, 'New entry');
          })
        }
      >
        Add Entry
      </button>
    </div>
  </div>
);
export const view = viewWith({ View });
`;

export const STYLE = `/* How the page of @NAME@ looks: every colour is one of Plicea's own (src/core/client/portal/css/tokens.css), so that it is
   right in the light and the dark theme, and every class begins with the tool's id. */
.@TOOL@ {
  overflow: auto;
}
.@TOOL@-page {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 8px;
  max-width: 720px;
  padding: 20px;
}
.@TOOL@-entry {
  display: flex;
  flex-direction: column;
  gap: 2px;
  width: 100%;
  padding: 10px 12px;
  text-align: left;
  color: var(--fg);
  background: var(--editor);
  border: 1px solid var(--line);
  border-radius: 6px;
}
.@TOOL@-entry.on {
  border-color: var(--accent);
}
.@TOOL@-entry span,
.@TOOL@-none {
  color: var(--muted);
}
`;
