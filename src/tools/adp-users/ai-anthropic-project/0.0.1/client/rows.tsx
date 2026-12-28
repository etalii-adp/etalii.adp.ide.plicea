/* The threads of a Claude project, as the viewer lists them (etalii.adp spec 119, FR-014, FR-017, FR-018): newest
   first, each with its title, its state and when it last changed; narrowed by a search of their titles and by their
   state; and drawn in parts, rows of one height, so that a project of hundreds of threads scrolls at once. A thread's
   context menu opens it in Claude where its source has an address for it, and forgets what was kept. */
import { Dropdown } from '../../../../../core/client/portal/tool/kit';
import type { VNode } from 'preact';
import type { Item, ToolHost } from '../../../../../core/client/portal/tool/kit';
import { FindBox } from '../../../../libraries/library-filter-bar/0.0.1/client/public';
import type { ThreadState } from '../format/read';
import { chooseThread, type Reading } from './live';
import { STATES, ROW, whenOf, threadMenu, useThreadRows } from './rows';
import { namesIn } from '../../../../../core/platform/fields';

export const ThreadRows = (props: { host: ToolHost; item: Item; reading: Reading }): VNode => {
  const {
    search,
    setSearch,
    finding,
    setFinding,
    state,
    setState,
    setTop,
    height,
    setHeight,
    list,
    shown,
    first,
    last,
    host,
    item,
    reading,
  } = useThreadRows(props);

  return (
    <div class="cp-list">
      <div class="cp-list-bar">
        <span class="cp-count">
          {shown.length === reading.threads.length
            ? `${reading.threads.length} ${reading.threads.length === 1 ? 'thread' : 'threads'}`
            : `${shown.length} of ${reading.threads.length}`}
        </span>
        <Dropdown
          class="cp-state-filter"
          aria-label="State"
          value={state}
          onChange={event => {
            setState(event.currentTarget.value as ThreadState | '');
          }}
        >
          <option value="">Every state</option>
          {namesIn(STATES).map(one => (
            <option key={one} value={one}>
              {STATES[one]}
            </option>
          ))}
        </Dropdown>
        <FindBox
          id="cp-find"
          title="Search threads"
          search={search}
          finding={finding}
          find={setSearch}
          seek={setFinding}
        />
      </div>
      <div
        class="cp-threads"
        role="listbox"
        aria-label="Threads"
        ref={list}
        onScroll={event => {
          setTop(event.currentTarget.scrollTop);
          setHeight(event.currentTarget.clientHeight || height);
        }}
      >
        <div class="cp-rows" style={{ height: `${shown.length * ROW}px` }}>
          {shown.slice(first, last).map((one, at) => (
            <div
              key={one.id}
              role="option"
              tabIndex={-1}
              aria-selected={one.id === reading.chosen}
              class={
                'cp-thread' + (one.id === reading.chosen ? ' on' : '') + (reading.changed.has(one.id) ? ' changed' : '')
              }
              style={{ top: `${(first + at) * ROW}px` }}
              data-thread={one.id}
              title={one.title}
              onClick={() => {
                chooseThread(host, item, reading, one.id);
              }}
              onContextMenu={event => {
                event.preventDefault();
                host.shell.menu(threadMenu(host, item, reading, one), event.clientX, event.clientY);
              }}
            >
              <span class={'cp-dot ' + one.state} title={STATES[one.state]} />
              <span class="cp-thread-title">{one.title}</span>
              <span class="cp-at">{whenOf(one.updated)}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
