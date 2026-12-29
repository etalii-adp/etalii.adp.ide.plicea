/* The bar under the Mapping while several passages are chosen: what is done to all of them, each as one step of undo. */
import type { VNode } from 'preact';
import { Dropdown } from '../../../../../../core/client/portal/tool/kit';
import { ico } from '../../../../../ide/ide-symbols/0.0.1/client/public';
import { DIRECTIONS } from '../../disk/values';
import { TARGETS, targetOf } from '../../format/goals';
import { proposedAmong } from '../../format/operations';
import { DIRECTION_NAMES } from '../../format/weighing';
import type { SdgDrawn } from '../opened';
import { useBulk } from './use-mapping';

export const Bulk = ({ of: { shown, state, edits, doc } }: { of: SdgDrawn }): VNode | null => {
  const { direction, setDirection, number, setNumber } = useBulk();
  const passages = state.selecting.ids.filter(one => one.startsWith('p:'));
  if (passages.length < 2) {
    return null;
  }
  const proposed = proposedAmong(doc, passages).length;
  const target = targetOf(number);
  return (
    <div class="sdg-bulk" role="toolbar" aria-label="What is done to the passages that are chosen">
      <b>{passages.length} chosen</b>
      {shown.locked ? (
        ''
      ) : (
        <>
          {proposed ? (
            <>
              <button
                type="button"
                class="btn pri"
                onClick={() => {
                  edits.acceptAll(passages);
                }}
              >
                {ico('check')} Accept {proposed} Proposed
              </button>
              <button
                type="button"
                class="btn"
                onClick={() => {
                  edits.refuseAll(passages);
                }}
              >
                Refuse
              </button>
            </>
          ) : (
            ''
          )}
          <Dropdown
            aria-label="What they do"
            value={direction}
            onChange={event => {
              setDirection(DIRECTIONS.find(one => one === event.currentTarget.value) ?? 'for');
            }}
          >
            {DIRECTIONS.map(one => (
              <option key={one} value={one}>
                {DIRECTION_NAMES[one]}
              </option>
            ))}
          </Dropdown>
          <input
            class="in"
            list="sdg-targets"
            placeholder="Target, as 7.2"
            aria-label="The number of the target"
            value={number}
            onInput={event => {
              setNumber(event.currentTarget.value);
            }}
          />
          <datalist id="sdg-targets">
            {TARGETS.map(one => (
              <option key={one.number} value={one.number}>
                {one.name}
              </option>
            ))}
          </datalist>
          <button
            type="button"
            class="btn"
            disabled={!target}
            onClick={() => {
              if (target) {
                edits.say(
                  passages.map(one => one.slice(2)),
                  target.number,
                  direction,
                );
                setNumber('');
              }
            }}
          >
            Say for All
          </button>
          <button
            type="button"
            class="btn"
            onClick={() => {
              edits.removeAll(passages);
            }}
          >
            Delete
          </button>
        </>
      )}
      <button
        type="button"
        class="ib"
        title="Choose none"
        onClick={() => {
          shown.pick('');
        }}
      >
        {ico('x')}
      </button>
    </div>
  );
};
