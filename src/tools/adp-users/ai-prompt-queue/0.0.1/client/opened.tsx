/* What the designer of a prompt queue looks like (etalii.adp spec 111): the fields of its header above its list; the
   bar with the tabs All, Prepared, Processing and Processed, how many rows show of how many, and Search; and the
   list: a header row that names the columns, the border of Type dragged to make it wider or narrower, a row for each entry with its status icon, its type on one line and its
   prompt in as many lines as it has, a line between every two rows, and what adds one at the end. Rows are selected as
   a list is everywhere, and the context menu of a row copies the prompts, sets their state and adds, moves and deletes
   entries. Every change is a splice of the file's text (queue.ts), written as one step of Undo. */
import type { VNode, RefObject } from 'preact';
import { Markdown } from '../../../../base/library-markdown/0.0.1/client/public';
import {
  KEYS,
  keyScope,
  PresenceRow,
  shownKeys as keysOf,
  Tab,
  TabCount,
  TabStrip,
} from '../../../../../core/client/common/tool/kit';
import { ico } from '../../../../ide/ide-symbols/0.0.1/client/public';
import { FindBox } from '../../../../libraries/library-filter-bar/0.0.1/client/public';
import { filtering, NEXT_SORT, STATE_NAMES, TAB_NAMES, TABS } from './filter';
import {
  changedEntry,
  changedField,
  changedTitle,
  copiedText,
  FIELDS,
  fieldOf,
  movedBefore,
  STATES,
  type Entry,
  type FieldName,
} from './queue';
import {
  viewWith,
  type QueuePage,
  LOOKS,
  sharedId,
  NOT_MOVED,
  SORTS,
  entries,
  grown,
  typing,
  under,
  useTyped,
  usePrompt,
  useQueueView,
} from './opened';

/* A field typed in: what is typed is its own until it is left, so that the view drawn again meanwhile, as when another
   change arrives, keeps it; leaving it hands what it holds over once, where it changed, as one step of Undo. Enter
   leaves a field of one line. Undo and Redo in a field are the page's, never the browser's: the browser keeps one
   history of the typing in every field of the page, and taking a step of it back would change another entry's field
   behind the queue's back, where the file never hears of it. What was typed is handed over first, so that it is the
   step Undo takes back, and the caret stays in the field. */
const Typed = (props: {
  value: string;
  many?: boolean;
  commit: (to: string) => void;
  undo: (redo: boolean) => void;
  /* where the field of several lines is kept, for who puts the caret in it */
  field?: RefObject<HTMLTextAreaElement | null>;
  class: string;
  readOnly: boolean;
  placeholder?: string;
  'aria-label'?: string;
  'data-field'?: string;
  rows?: number;
}): VNode => {
  const { draft, typeIn, done, steps, value, many, field, rest } = useTyped(props);

  return many ? (
    <textarea
      {...rest}
      value={draft ?? value}
      ref={area => {
        grown(area);
        if (field) {
          field.current = area;
        }
      }}
      onInput={event => {
        typeIn(event.currentTarget.value);
        grown(event.currentTarget);
      }}
      onBlur={event => {
        done(event.currentTarget.value);
      }}
      {...steps}
    />
  ) : (
    <input
      {...rest}
      value={draft ?? value}
      onInput={event => {
        typeIn(event.currentTarget.value);
      }}
      onBlur={event => {
        done(event.currentTarget.value);
      }}
      onBeforeInput={steps.onBeforeInput}
      onKeyDown={event => {
        if (event.key === 'Enter' && !event.ctrlKey && !event.metaKey) {
          event.currentTarget.blur();
        } else {
          steps.onKeyDown(event);
        }
      }}
    />
  );
};

/* The prompt of an entry: its text shown as Markdown reads, and typed in as the text it is. A press on it, or the focus
   reaching it by the keyboard, puts it in its field, with the caret where the text ends; leaving the field shows it as
   Markdown again. A prompt with no text, and one that takes the caret, is its field at once. What is written is the
   text as it was typed, so the file nests it as it always did. A link opens outside the queue. */
const Prompt = (props: {
  value: string;
  readOnly: boolean;
  commit: (to: string) => void;
  undo: (redo: boolean) => void;
}): VNode => {
  const { value, readOnly, commit, undo, typing, type, field, tree } = usePrompt(props);

  if (typing || !tree) {
    return (
      <div
        class="pq-typing"
        onFocusOut={event => !event.currentTarget.contains(event.relatedTarget as Node) && type(false)}
      >
        <Typed
          class="in pq-prompt"
          aria-label="Prompt"
          placeholder="Prompt"
          many
          rows={1}
          readOnly={readOnly}
          value={value}
          commit={commit}
          undo={undo}
          field={field}
        />
      </div>
    );
  }
  return (
    <div
      class="pq-md"
      role="textbox"
      aria-label="Prompt"
      aria-multiline="true"
      aria-readonly={readOnly}
      tabIndex={0}
      data-field="prompt"
      onMouseDown={event => (event.target as Element).closest('a') && event.preventDefault()}
      onFocus={() => !readOnly && type(true)}
      onClick={event => !readOnly && !(event.target as Element).closest('a') && type(true)}
    >
      <Markdown
        tree={tree}
        follow={address => /^https?:/i.test(address) && window.open(address, '_blank', 'noopener')}
      />
    </div>
  );
};

/* A field of the header: one line, or several for the preamble; written when it is left. */
const HeaderField = ({
  label,
  value,
  many,
  locked,
  set,
  undo,
  name,
}: {
  label: string;
  value: string;
  many?: boolean;
  locked: boolean;
  set: (to: string) => void;
  undo: (redo: boolean) => void;
  name: string;
}): VNode => (
  <label class="pq-field">
    <span class="pq-label">{label}</span>
    <Typed
      class={many ? 'in pq-text' : 'in'}
      data-field={name}
      many={many}
      rows={many ? 2 : undefined}
      readOnly={locked}
      value={value}
      commit={set}
      undo={undo}
    />
  </label>
);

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

/* the tool, drawn with this template */
export const view = viewWith({ QueueView });
