/* What an SDG evaluation looks like. It is a companion of a document in Markdown, HTML or PDF, and says of passages of
   that document what they do for the 169 targets of the Sustainable Development Goals. It shows in three ways beside
   its text: the Mapping, a table of the passages against the goals; the Document, with the passages marked in it; and
   the Ring, with the targets round the passages. What is selected in one is selected in the others.

   While it is shared with others (spec 102), what they marked shows, with the row of who takes part at the bottom. */
import type { VNode } from 'preact';
import { LevelHead, PresenceRow, Search, Side, keyScope } from '../../../../../core/client/portal/tool/kit';
import { useLinkedKeys } from '../../../../ide/ide-links/0.0.1/client/public';
import { ico } from '../../../../ide/ide-symbols/0.0.1/client/public';
import { STATES, STATE_NAMES } from '../format/weighing';
import { Chooser } from './choosing/chooser';
import { editsOf } from './edits';
import { Legend } from './legend';
import { FILTERS } from './looks';
import { Mapping } from './mapping/mapping.tsx';
import { type SdgDrawn, viewWith } from './opened';
import { Paper } from './document/paper.tsx';
import { Ring } from './ring/ring.tsx';
import { type SdgShown, linkKeyOf, stepped, useSdgState } from './use-sdg';

/* what narrows the view, beside the breadcrumbs */
const Controls = ({ of: { shown, state } }: { of: SdgDrawn }): VNode => {
  const { look, setLook } = state;
  return (
    <Side>
      {shown.shows === 'ring' ? (
        <>
          {STATES.map(one => (
            <button
              key={one}
              type="button"
              class={`btn sdg-pill s-${one}`}
              aria-pressed={look.state === one}
              title={`Brings forward what is: ${STATE_NAMES[one].toLowerCase()}`}
              onClick={() => {
                setLook({ state: look.state === one ? '' : one });
              }}
            >
              {STATE_NAMES[one]}
            </button>
          ))}
          <button
            type="button"
            class="btn"
            id="sdg-tensions"
            aria-pressed={look.tensions}
            title="Shows how the targets work on each other, in place of the passages"
            onClick={() => {
              setLook({ tensions: !look.tensions });
            }}
          >
            {ico('relation')} Tensions
          </button>
        </>
      ) : (
        ''
      )}
      {shown.shows === 'mapping' ? (
        <>
          {FILTERS.map(([filter, says]) => (
            <button
              key={filter}
              type="button"
              class="btn sdg-pill"
              aria-pressed={look.filter === filter}
              onClick={() => {
                setLook({ filter: look.filter === filter ? '' : filter });
              }}
            >
              {says}
            </button>
          ))}
          <Search value={state.words} find={state.find} label="Search the passages" />
        </>
      ) : (
        ''
      )}
    </Side>
  );
};

/* what the links to its passages and targets arrive at, whichever view shows */
const Anchors = ({ of: { doc, state } }: { of: SdgDrawn }): VNode => (
  <div class="sdg-anchors" aria-hidden="true">
    {doc.passages.map(one => (
      <span key={one.id} data-item={one.id} />
    ))}
    {[...new Set([...state.at.byTarget.keys(), ...doc.linkedTargets.map(one => one.target)])].map(target => (
      <span key={target} data-item={linkKeyOf(doc, `t:${target}`)} />
    ))}
  </div>
);

export const Sdg = (shown: SdgShown): VNode => {
  const { host, item, locked, up, change, together } = shown;
  const state = useSdgState(shown);
  const { step } = state;
  const linked = useLinkedKeys(host, item);
  const edits = editsOf(shown, state, event => stepped(event, step.current));
  const { doc, reading, sections, shared } = state;
  if (!doc) {
    return <div class="tool" />;
  }
  const set = (path: string): void => {
    void change(d => {
      d.document = path;
    }).then(() => {
      state.ask(false);
    });
  };
  const asks = !doc.document || state.choosing || !!reading.refused;
  if (asks) {
    return (
      <div class="tool">
        <LevelHead up={up} />
        {locked || (shared && !doc.document) ? (
          <div class="hint">{reading.refused ?? 'No document is chosen for this evaluation yet.'}</div>
        ) : (
          <Chooser
            host={host}
            item={item}
            set={set}
            refused={reading.refused && `${doc.document} cannot be read. ${reading.refused}`}
            leave={
              state.choosing
                ? () => {
                    state.ask(false);
                  }
                : undefined
            }
          />
        )}
      </div>
    );
  }
  const of: SdgDrawn = {
    shown,
    state,
    edits,
    doc,
    linked,
    lost: passage => !!reading.source && sections.homes.get(passage)?.id === 'lost',
  };
  if (shown.shows !== 'mapping') {
    step.current = null;
  }
  return (
    <div class={`tool sdg sdg-in-${shown.shows}`} ref={keyScope(edits.keys)}>
      <Controls of={of} />
      <div
        class="tbody sdg-body"
        ref={state.room}
        role="presentation"
        onPointerDown={state.unfollow}
        onPointerUp={state.looked}
        onWheel={state.looked}
        onClick={state.looked}
      >
        <Anchors of={of} />
        {shown.shows === 'ring' ? (
          <Ring of={of} />
        ) : (
          <>
            <LevelHead up={up} />
            {shown.shows === 'document' ? <Paper of={of} /> : <Mapping of={of} />}
          </>
        )}
        <Legend of={of} />
        {shared ? <PresenceRow presence={shared} follow={id => together?.follow(id)} /> : null}
      </div>
    </div>
  );
};

/* the tool, drawn with this template */
export const view = viewWith({ Sdg });
