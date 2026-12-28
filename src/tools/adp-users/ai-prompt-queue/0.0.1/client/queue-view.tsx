/* What a prompt queue looks like. */
import { LOOKS, NOT_MOVED, type QueuePage, SORTS, entries, sharedId, typing, under } from './opened';
import type { VNode } from 'preact';
import { useQueueView } from './use-queue-view';
import {
  type Entry,
  FIELDS,
  type FieldName,
  STATES,
  changedEntry,
  changedField,
  changedTitle,
  copiedText,
  fieldOf,
  movedBefore,
} from '../format/queue';
import { ico } from '../../../../ide/ide-symbols/0.0.1/client/public';
import { NEXT_SORT, STATE_NAMES, TABS, TAB_NAMES, filtering } from './filter';
import { HeaderField, Prompt, Typed } from './typed.tsx';
import {
  KEYS,
  PresenceRow,
  Tab,
  TabCount,
  TabStrip,
  keyScope,
  shownKeys as keysOf,
} from '../../../../../core/client/portal/tool/kit';
import { FindBox } from '../../../../libraries/library-filter-bar/0.0.1/client/public';

export const QueueView = (page: QueuePage): VNode => {
  const {
    unfolded,
    unfold,
    queue,
    locked,
    filter,
    finding,
    seek,
    typeWidth,
    selected,
    dragged,
    drag,
    over,
    overAt,
    list,
    together,
    shared,
    pickedBy,
    ordered,
    shown,
    shownKeys,
    ats,
    now,
    write,
    undo,
    writeInPlace,
    setFilter,
    pickAt,
    add,
    setState,
    click,
    menuOfQueue,
    menuOf,
    keys,
    typingKeys,
    paste,
    resizeType,
    resetType,
    counts,
  } = useQueueView(page);

  const row = (entry: Entry): VNode => {
    const look = LOOKS[entry.state];
    const on = selected.includes(entry.key);
    const other = pickedBy.get(sharedId(entry.key));
    return (
      <div
        key={`e.${entry.at}`}
        class={
          'pq-row' +
          (on ? ' on' : '') +
          (other ? ' co-picked' : '') +
          (over === entry.at && dragged && !dragged.includes(entry.at) ? ' to' : '') +
          (dragged?.includes(entry.at) ? ' drag' : '')
        }
        role="row"
        tabIndex={-1}
        aria-selected={on}
        data-key={entry.key}
        style={other ? `--av:var(--${other.colour})` : undefined}
        data-picked-by={other?.id}
        data-at={entry.at}
        data-state={entry.state}
        onMouseDown={event => {
          if (event.button === 0 && !typing(event.target) && !(event.target as Element).closest('button, .pq-md')) {
            click(entry, event);
          }
        }}
        onContextMenu={event => {
          menuOf(entry, event);
        }}
        onDragOver={event => {
          if (!dragged) {
            return;
          }
          event.preventDefault();
          overAt(entry.at);
        }}
        onDrop={event => {
          event.preventDefault();
          if (!dragged) {
            return;
          }
          const moved = movedBefore(now.current, dragged, entry.at);
          write(moved.text, 'Move');
          pickAt(moved.text, moved.ats);
          drag(null);
          overAt(null);
        }}
      >
        <span
          class="pq-grip"
          title={locked ? undefined : ordered ? NOT_MOVED : 'Drag to move'}
          draggable={!locked && !ordered}
          onDragStart={event => {
            const moving = on && ats.length ? ats : [entry.at];
            drag(moving);
            event.dataTransfer?.setData('text/plain', copiedText(queue, moving));
          }}
          onDragEnd={() => {
            drag(null);
            overAt(null);
          }}
        >
          {locked ? '' : ico('menu')}
        </span>
        <button
          class="ib pq-state"
          title={STATE_NAMES[entry.state]}
          aria-label={STATE_NAMES[entry.state]}
          data-state-icon={entry.state}
          onClick={event => {
            if (locked) {
              return;
            }
            const on2 = selected.includes(entry.key) && ats.length ? ats : [entry.at];
            under(
              page,
              event.currentTarget,
              STATES.map(state => ({
                label: STATE_NAMES[state],
                icon: LOOKS[state].icon,
                action: () => {
                  setState(on2, state);
                },
              })),
            );
          }}
        >
          {ico(look.icon, look.colour)}
        </button>
        <Typed
          class="in pq-type"
          aria-label="Type"
          placeholder="Type"
          readOnly={locked}
          value={entry.type}
          commit={to => {
            writeInPlace(changedEntry(now.current, entry.at, { type: to }), 'Change type');
          }}
          undo={undo}
        />
        <div class="pq-cell">
          <Prompt
            readOnly={locked}
            value={entry.prompt}
            commit={to => {
              writeInPlace(changedEntry(now.current, entry.at, { prompt: to }), 'Change prompt');
            }}
            undo={undo}
          />
          {entry.extra ? <span class="pq-extra">{entry.extra}</span> : ''}
        </div>
      </div>
    );
  };

  /* the rows in the order of the file: the entries that show, and the notes where no filter leaves rows out */
  const rows =
    filtering(filter) || ordered
      ? shown.map(row)
      : queue.rows.map(one =>
          one.row === 'entry' ? (
            row(one)
          ) : (
            <div key={`n.${one.from}`} class="pq-note" data-note={one.from} title="Kept as it is in the file">
              {one.text}
            </div>
          ),
        );

  return (
    <div
      class="tool pq"
      role="group"
      aria-label="Prompt queue"
      tabIndex={-1}
      ref={keyScope(keys)}
      onKeyDown={typingKeys}
      onPaste={paste}
      onContextMenu={menuOfQueue}
    >
      <div class="scroll" ref={list}>
        <div class={'pq-head' + (unfolded ? ' open' : '')}>
          <div class="pq-line">
            <button
              class="pq-fold"
              data-fold=""
              aria-expanded={unfolded}
              title={
                unfolded ? 'Hide the description, target and preamble' : 'Show the description, target and preamble'
              }
              onClick={() => {
                unfold(!unfolded);
              }}
            >
              {ico('chev')}
            </button>
            <Typed
              class="in pq-title"
              aria-label="Title"
              placeholder="Title"
              readOnly={locked}
              value={queue.title}
              commit={to => {
                write(changedTitle(now.current, to), 'Rename queue');
              }}
              undo={undo}
            />
          </div>
          {unfolded &&
            FIELDS.map((name: FieldName) => (
              <HeaderField
                key={name}
                name={name.toLowerCase()}
                label={name === 'Preamble' ? 'Copy preamble' : name}
                value={fieldOf(queue, name)}
                many={name === 'Preamble'}
                locked={locked}
                set={to => {
                  write(changedField(now.current, name, to), `Change ${name.toLowerCase()}`);
                }}
                undo={undo}
              />
            ))}
          {unfolded &&
            queue.fields
              .filter(field => !field.known)
              .map(field => (
                <div class="pq-field pq-kept" title="Kept as it is in the file">
                  <span class="pq-label">{field.name}</span>
                  <span>{field.value}</span>
                </div>
              ))}
          {page.locked ? (
            <div class="pq-locked">
              {ico('lock')}
              {page.locked}
            </div>
          ) : (
            ''
          )}
        </div>
        <div class="tb fb-bar pq-bar">
          <TabStrip label="Status" class="pq-states" inline>
            {TABS.map(tab => (
              <Tab
                key={tab}
                data-tab={tab}
                on={filter.tab === tab}
                choose={() => {
                  setFilter({ ...filter, tab });
                }}
              >
                {tab === 'all' ? '' : ico(LOOKS[tab].icon, LOOKS[tab].colour)}
                {TAB_NAMES[tab]}
                <TabCount count={counts[tab]} />
              </Tab>
            ))}
          </TabStrip>
          <span class="sp"></span>
          <span class="pq-count" data-count>
            {filtering(filter) ? `${shown.length} of ${queue.entries.length}` : entries(queue.entries.length)}
          </span>
          <FindBox
            id="pq-find"
            title="Search the prompts"
            search={filter.search}
            finding={finding}
            find={search => {
              setFilter({ ...filter, search });
            }}
            seek={seek}
          />
        </div>
        <div
          class="pq-list"
          role="grid"
          aria-multiselectable="true"
          aria-rowcount={shown.length}
          style={typeWidth ? `--pq-type:${typeWidth}px` : undefined}
        >
          <div class="pq-row pq-cols" role="row">
            <span></span>
            <span class="pq-col" title="Status">
              {ico('check')}
            </span>
            <span class="pq-col pq-col-type" data-col="type">
              <button
                class="pq-sort"
                data-sort={filter.sort}
                aria-label={`Type, sorted ${filter.sort === 'none' ? 'as in the file' : filter.sort === 'asc' ? 'ascending' : 'descending'}`}
                title="Sort by type: ascending, descending, and as in the file"
                onClick={() => {
                  setFilter({ ...filter, sort: NEXT_SORT[filter.sort] });
                }}
              >
                Type{SORTS[filter.sort]}
              </button>
              <span
                class="pq-size"
                title="Drag to make the column wider or narrower; double-click for its first width"
                onPointerDown={resizeType}
                onDblClick={resetType}
              ></span>
            </span>
            <span class="pq-col">Prompt</span>
          </div>
          {rows}
          {shownKeys.size === 0 && queue.entries.length ? (
            <div class="pq-none">No entry matches the tab and the search.</div>
          ) : (
            ''
          )}
          {queue.entries.length === 0 && !locked ? (
            <div class="pq-none" data-hint>
              {`Press Add entry or ${keysOf(KEYS.addEntry)} to add your first prompt`}
            </div>
          ) : (
            ''
          )}
          {locked ? (
            ''
          ) : (
            <div
              class={'pq-adds' + (dragged && over === -1 ? ' to' : '')}
              onDragOver={event => {
                if (!dragged) {
                  return;
                }
                event.preventDefault();
                overAt(-1);
              }}
              onDrop={event => {
                event.preventDefault();
                if (!dragged) {
                  return;
                }
                const moved = movedBefore(now.current, dragged);
                write(moved.text, 'Move');
                pickAt(moved.text, moved.ats);
                drag(null);
                overAt(null);
              }}
            >
              <button
                class="lnk"
                id="pq-add"
                title={keysOf(KEYS.addEntry)}
                onClick={() => {
                  add();
                }}
              >
                {ico('plus')}
                Add entry
              </button>
            </div>
          )}
        </div>
      </div>
      {shared ? <PresenceRow presence={shared} follow={id => together?.follow(id)} /> : null}
    </div>
  );
};
