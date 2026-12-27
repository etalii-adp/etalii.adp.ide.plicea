/* What the page of a network client looks like (page.ts works out everything it draws): the list of requests at the left,
   the request that is chosen with its address and Send over its tabs, and its answer below or beside it. */
import { type ClientPage, type ClientShown, VARIABLES } from './page';
import type { VNode } from 'preact';
import { Act, Line, List } from './pairs.tsx';
import { ico } from '../../../../ide/ide-symbols/0.0.1/client/public';
import { useClient } from './use-client';
import { Sash } from '../../../../../core/client/common/tool/kit';
import { Request } from './request.tsx';
import { AnswerPane } from './answer-pane.tsx';
import { viewWith } from './use-typed';

/* the variables, and the secrets each person sets for themselves */
const Variables = ({ p }: { p: ClientPage }): VNode => (
  <section class="nc-request" aria-label="Variables">
    <div class="nc-checks">
      <p class="nc-none">
        A request names a variable as {'{{name}}'}, in its address, its headers or anything else it sends. The value of
        a secret is yours: it stays with this Plicea, and is never in the file.
      </p>
      <div class="nc-grid" role="group" aria-label="Variables">
        {(p.doc.variables ?? []).map(one => (
          <div key={one.id} class="nc-grid-row nc-variable">
            <Line
              value={one.name}
              label="Name"
              locked={p.locked}
              commit={name => {
                p.setVariable(one.id, { name });
              }}
            />
            {one.secret ? (
              <Line
                key="secret"
                value=""
                label={`Value of ${one.name}`}
                hint={p.isSet(one.id) ? 'Set. Type to replace it' : 'Not set yet'}
                secret
                locked={false}
                commit={value => {
                  p.setSecret(one.id, value);
                }}
              />
            ) : (
              <Line
                key="value"
                value={one.value ?? ''}
                label={`Value of ${one.name}`}
                locked={p.locked}
                commit={value => {
                  p.setVariable(one.id, { value });
                }}
              />
            )}
            <label class="nc-secret">
              <input
                type="checkbox"
                checked={!!one.secret}
                disabled={p.locked}
                onChange={event => {
                  p.setVariable(one.id, { secret: event.currentTarget.checked });
                }}
              />
              Secret
            </label>
            <Act
              icon="trash"
              says={`Remove ${one.name}`}
              off={p.locked}
              act={() => {
                p.removeVariable(one.id);
              }}
            />
          </div>
        ))}
      </div>
      <div class="nc-buttons">
        <button type="button" class="btn" disabled={p.locked} onClick={p.addVariable}>
          {ico('plus')}
          Add Variable
        </button>
      </div>
    </div>
  </section>
);

/** The page of a network client. */
export const NetworkClientPage = (shown: ClientShown): VNode => {
  const p = useClient(shown);
  return (
    <div class="tool nc" style={p.sized}>
      <List p={p} />
      <Sash id="nc-sash-list" grab={p.resizeList} />
      {p.picked === VARIABLES ? (
        <Variables p={p} />
      ) : p.request ? (
        <div class={'nc-panes' + (p.below ? ' nc-below' : '')}>
          <Request p={p} request={p.request} />
          <Sash id="nc-sash-answer" row={p.below} grab={p.resizeAnswer} />
          <AnswerPane p={p} />
        </div>
      ) : (
        <div class="hint">
          <p>No requests yet.</p>
          <button type="button" class="btn pri" disabled={p.locked} onClick={p.add}>
            Add Request
          </button>
        </div>
      )}
    </div>
  );
};
/** The tool of a protocol, drawn with this page: the client/opened.ts of each network client. */
export const clientView = viewWith(NetworkClientPage);
