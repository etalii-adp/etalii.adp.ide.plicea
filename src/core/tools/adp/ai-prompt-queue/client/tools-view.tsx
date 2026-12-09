/* What the designer of a prompt queue looks like (etalii.adp spec 111): the fields of its header above its list; the
   bar with the filter's items, how many rows show of how many, Filter and Search, whose editor opens under it; and the
   list: a header row that names the columns, a row for each entry with its status icon, its type on one line and its
   prompt in as many lines as it has, a line between every two rows, and what adds one at the end. Rows are selected as
   a list is everywhere, and the context menu of a row copies the prompts, sets their state and adds, moves and deletes
   entries. Every change is a splice of the file's text (tools-queue.ts), written as one step of Undo. */
import type { VNode } from 'preact';
import type { RefObject } from 'preact';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import { Markdown, treeOf } from '../../../client/markdown.tsx';
import {
  ico,
  PresenceRow,
  type Collaborator,
  type Doing,
  type Edits,
  type MenuEntry,
  type Presence,
} from '../../../../client/common/tool/kit';
import { ConditionLine, Conditions, FilterItem, FindBox } from '../../../client/filter-bar.tsx';
import {
  comparesNothing,
  COMPARES,
  filtering,
  NO_FILTER,
  ON,
  OPERATORS,
  saysOf,
  shownOf,
  STATE_NAMES,
  type FilterOn,
  type QueueCondition,
  type QueueFilter,
  type QueueOperator,
} from './tools-filter';
import {
  addedEntry,
  changedEntries,
  changedEntry,
  changedField,
  changedTitle,
  copiedText,
  FIELDS,
  fieldOf,
  movedBefore,
  movedEntries,
  readQueue,
  removedEntries,
  STATES,
  typesOf,
  type Entry,
  type EntryState,
  type FieldName,
  type Queue,
} from './tools-queue';

/* what the page hands the view: the text it shows, how it writes and keeps, and what it asks of the page */
export interface QueuePage {
  text: string;
  /* why the queue cannot be changed, or nothing */
  locked: string | null;
  write: (text: string, label: string, from: string) => void;
  menu: (items: MenuEntry[], x: number, y: number) => void;
  toast: (message: string) => void;
  clipboard: (text: string) => Promise<void>;
  /* the filter as this browser kept it for the queue, and keeping it */
  kept: QueueFilter;
  keep: (filter: QueueFilter) => void;
  /* says what the Edit menu and its keys do while the queue shows */
  edits: (edits: () => Edits) => void;
  /* the collaboration on the queue, where the page offers one (spec 102) */
  together?: Together;
}

/* what the page offers of a collaboration on the queue: the entry "Collaborate" of its context menu, what the others
   are doing, and telling them what this page does */
export interface Together {
  offer(): MenuEntry | null;
  presence(): Presence | null;
  watch(changed: () => void): () => void;
  report(what: Doing): void;
  follow(id: string | null): void;
}

/* the icon, the colour and the name of each state */
const LOOKS: Record<EntryState, { icon: string; colour: string }> = {
  prepared: { icon: 'clock', colour: 'c-muted' },
  processing: { icon: 'play', colour: 'c-orange' },
  processed: { icon: 'check', colour: 'c-green' },
};
/* What names an entry to the others where the queue is shared: its key, which is read alike from alike texts, made a
   word of letters and digits as the collaboration's ids are (FNV-1a, two rounds). */
const sharedId = (key: string): string => {
  let one = 0x811c9dc5;
  let two = 0x01000193;
  for (let at = 0; at < key.length; at++) {
    one = Math.imul(one ^ key.charCodeAt(at), 0x01000193) >>> 0;
    two = Math.imul(two ^ key.charCodeAt(at), 0x811c9dc5) >>> 0;
  }
  return `e${one.toString(36)}${two.toString(36)}`;
};
const prompts = (count: number): string => `${count} ${count === 1 ? 'prompt' : 'prompts'}`;
const entries = (count: number): string => `${count} ${count === 1 ? 'entry' : 'entries'}`;

/* a text area as high as the lines it holds */
const grown = (area: HTMLTextAreaElement | null): void => {
  if (!area) return;
  area.style.height = 'auto';
  area.style.height = `${area.scrollHeight + 2}px`;
};

/* A field typed in: what is typed is its own until it is left, so that the view drawn again meanwhile, as when another
   change arrives, keeps it; leaving it hands what it holds over once, where it changed. Enter leaves a field of one
   line. */
const Typed = ({
  value,
  many,
  commit,
  field,
  ...rest
}: {
  value: string;
  many?: boolean;
  commit: (to: string) => void;
  /* where the field of several lines is kept, for who puts the caret in it */
  field?: RefObject<HTMLTextAreaElement | null>;
  class: string;
  readOnly: boolean;
  placeholder?: string;
  'aria-label'?: string;
  'data-field'?: string;
  rows?: number;
}): VNode => {
  const [draft, typeIn] = useState<string | null>(null);
  const done = (to: string): void => {
    typeIn(null);
    if (to !== value) commit(to);
  };
  return many ? (
    <textarea
      {...rest}
      value={draft ?? value}
      ref={area => {
        grown(area);
        if (field) field.current = area;
      }}
      onInput={event => {
        typeIn(event.currentTarget.value);
        grown(event.currentTarget);
      }}
      onBlur={event => done(event.currentTarget.value)}
    />
  ) : (
    <input
      {...rest}
      value={draft ?? value}
      onInput={event => typeIn(event.currentTarget.value)}
      onBlur={event => done(event.currentTarget.value)}
      onKeyDown={event => event.key === 'Enter' && !event.ctrlKey && !event.metaKey && event.currentTarget.blur()}
    />
  );
};

/* The prompt of an entry: its text shown as Markdown reads, and typed in as the text it is. A press on it, or the focus
   reaching it by the keyboard, puts it in its field, with the caret where the text ends; leaving the field shows it as
   Markdown again. A prompt with no text, and one that takes the caret, is its field at once. What is written is the
   text as it was typed, so the file nests it as it always did. A link opens outside the queue. */
const Prompt = ({
  value,
  readOnly,
  commit,
}: {
  value: string;
  readOnly: boolean;
  commit: (to: string) => void;
}): VNode => {
  const [typing, type] = useState(false);
  const field = useRef<HTMLTextAreaElement>(null);
  useLayoutEffect(() => {
    if (!typing || !field.current) return;
    field.current.focus();
    field.current.setSelectionRange(field.current.value.length, field.current.value.length);
  }, [typing]);
  const tree = useMemo(() => (value.trim() ? treeOf(value) : undefined), [value]);
  if (typing || !tree)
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
          field={field}
        />
      </div>
    );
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

/* whether a key was pressed while text is typed, where it belongs to the typing */
const typing = (target: EventTarget | null): boolean =>
  target instanceof HTMLInputElement ||
  target instanceof HTMLTextAreaElement ||
  target instanceof HTMLSelectElement ||
  (target instanceof HTMLElement && target.isContentEditable);

/* the menu under a button */
const under = (page: QueuePage, button: HTMLElement, items: MenuEntry[]): void => {
  const box = button.getBoundingClientRect();
  page.menu(items, box.left, box.bottom + 3);
};

/* A field of the header: one line, or several for the preamble; written when it is left. */
const HeaderField = ({
  label,
  value,
  many,
  locked,
  set,
  name,
}: {
  label: string;
  value: string;
  many?: boolean;
  locked: boolean;
  set: (to: string) => void;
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
    />
  </label>
);

/* One condition of the filter: Type or Status, how it compares, and with what: one or more states, or a type chosen
   from those of the queue or typed. */
const Condition = ({
  condition,
  at,
  types,
  set,
  remove,
}: {
  condition: QueueCondition;
  at: number;
  types: readonly string[];
  set: (to: QueueCondition) => void;
  remove: () => void;
}): VNode => (
  <ConditionLine at={String(at)} remove={remove}>
    <select
      class="in"
      aria-label="Column"
      data-by={at}
      value={condition.on}
      onChange={event => {
        const on = event.currentTarget.value as FilterOn;
        set({ on, operator: OPERATORS[on][0], values: [] });
      }}
    >
      {(['type', 'status'] as const).map(on => (
        <option value={on}>{ON[on]}</option>
      ))}
    </select>
    <select
      class="in"
      aria-label="Comparison"
      data-compares={at}
      value={condition.operator}
      onChange={event => set({ ...condition, operator: event.currentTarget.value as QueueOperator })}
    >
      {OPERATORS[condition.on].map(operator => (
        <option value={operator}>{COMPARES[operator]}</option>
      ))}
    </select>
    {comparesNothing(condition.operator) ? (
      ''
    ) : condition.on === 'status' ? (
      STATES.map(state => (
        <label class="pq-choice">
          <input
            type="checkbox"
            data-state-of={at}
            value={state}
            checked={condition.values.includes(state)}
            onChange={event =>
              set({
                ...condition,
                values: event.currentTarget.checked
                  ? STATES.filter(one => one === state || condition.values.includes(one))
                  : condition.values.filter(one => one !== state),
              })
            }
          />
          {ico(LOOKS[state].icon, LOOKS[state].colour)}
          {STATE_NAMES[state]}
        </label>
      ))
    ) : (
      <>
        <input
          class="in"
          aria-label="What the type is compared with"
          data-value={at}
          list={`pq-types-${at}`}
          value={condition.values[0] ?? ''}
          onChange={event => set({ ...condition, values: [event.currentTarget.value.trim()].filter(Boolean) })}
          onKeyDown={event => event.key === 'Enter' && event.currentTarget.blur()}
        />
        <datalist id={`pq-types-${at}`}>
          {types.map(type => (
            <option value={type} />
          ))}
        </datalist>
      </>
    )}
  </ConditionLine>
);

export const QueueView = (page: QueuePage): VNode => {
  /* what this view wrote last, with the texts the page may still hand before it: the one it had then, and what this
     view wrote in between, which a storage that answers a moment later hands one after the other. It is shown until
     the page hands a text that is none of them */
  const [own, wrote] = useState<{ before: readonly string[]; text: string } | null>(null);
  /* the header shows its title line alone until it is opened (Peter, 2026-12-08) */
  const [unfolded, unfold] = useState(false);
  const text = own?.before.includes(page.text) ? own.text : page.text;
  /* once the page hands what was written, a text from before it is the page's again, as after Undo */
  useEffect(() => {
    if (own && page.text === own.text) wrote(null);
  }, [own, page.text]);
  const queue: Queue = readQueue(text);
  const locked = !!page.locked;
  const [filter, filterWith] = useState<QueueFilter>(page.kept);
  const [kept, keepIn] = useState<ReadonlySet<string>>(new Set());
  const [finding, seek] = useState(false);
  const [editing, edit] = useState(false);
  const [selected, select] = useState<readonly string[]>([]);
  const anchor = useRef<string>('');
  /* the entry whose prompt takes the caret once it is drawn */
  const [caret, caretTo] = useState<string>('');
  const [dragged, drag] = useState<readonly number[] | null>(null);
  const [over, overAt] = useState<number | null>(null);
  const list = useRef<HTMLDivElement>(null);
  /* the others, where the queue is shared: drawn again as they come and go, told what this page selects */
  const { together } = page;
  const [, again] = useState(0);
  useEffect(() => together?.watch(() => again(times => times + 1)), [together]);
  const shared = together?.presence() ?? null;
  useEffect(() => {
    if (shared) together?.report({ selection: selected.map(sharedId) });
  }, [selected, !!shared]);
  /* the rows the others have selected, each with the first who has */
  const pickedBy = new Map<string, Collaborator>();
  for (const other of shared?.others ?? [])
    for (const one of other.selection) if (!pickedBy.has(one)) pickedBy.set(one, other);

  const shown = shownOf(queue, filter, kept);
  const shownKeys = new Set(shown.map(entry => entry.key));
  /* what is selected and shows, in the order of the queue */
  const picked = shown.filter(entry => selected.includes(entry.key));
  const ats = picked.map(entry => entry.at);

  /* the text as it is now, also between a write and the drawing that follows it, which each change is made from */
  const now = useRef(text);
  now.current = text;
  const write = (next: string, label: string): void => {
    const from = now.current;
    if (locked || next === from) return;
    now.current = next;
    wrote(last =>
      last?.before.includes(page.text)
        ? { before: [...last.before, last.text], text: next }
        : { before: [page.text], text: next },
    );
    page.write(next, label, from);
  };
  /* an entry changed in its place: what was selected or kept in sight at a place still is, by the entry there now */
  const writeInPlace = (next: string, label: string): void => {
    const [before, after] = [readQueue(now.current).entries, readQueue(next).entries];
    const moved = (keys: Iterable<string>): string[] =>
      [...keys].flatMap(key => {
        const at = before.find(one => one.key === key)?.at;
        return at === undefined || !after[at] ? [] : [after[at].key];
      });
    write(next, label);
    select(moved(selected));
    if (anchor.current) anchor.current = moved([anchor.current])[0] ?? '';
    if (kept.size) keepIn(new Set(moved(kept)));
  };
  const setFilter = (next: QueueFilter): void => {
    filterWith(next);
    /* what was added while the filter was on shows until it changes */
    keepIn(new Set());
    page.keep(next);
  };
  /* the entries at these places of the text that will be written are selected, and the first takes the caret */
  const pickAt = (next: string, places: readonly number[], focus = false): void => {
    const after = readQueue(next).entries;
    const keys = places.map(at => after[at]?.key).filter((key): key is string => !!key);
    select(keys);
    anchor.current = keys[0] ?? '';
    if (filtering(filter)) keepIn(new Set([...kept, ...keys]));
    if (focus && keys[0]) caretTo(keys[0]);
  };

  /* ---- what is done to entries ---- */
  const add = (before?: number, type = '', prompt = ''): void => {
    if (locked) return;
    const added = addedEntry(now.current, { type, prompt }, before);
    write(added.text, 'Add entry');
    pickAt(added.text, [added.at], true);
  };
  const setState = (on: readonly number[], state: EntryState): void => {
    const next = changedEntries(now.current, on, { state });
    write(next, `Set state to ${STATE_NAMES[state]}`);
    pickAt(next, on);
  };
  const remove = (on: readonly number[]): void => {
    if (locked || !on.length) return;
    write(removedEntries(now.current, on), `Delete ${entries(on.length)}`);
    select([]);
  };
  const move = (on: readonly number[], by: -1 | 1): void => {
    if (locked || !on.length) return;
    const moved = movedEntries(now.current, on, by);
    write(moved.text, by < 0 ? 'Move up' : 'Move down');
    pickAt(moved.text, moved.ats);
  };
  const copy = async (on: readonly number[], thenProcessing = false): Promise<void> => {
    const copied = copiedText(queue, on);
    const said = on.filter(at => queue.entries[at]?.prompt.trim()).length;
    try {
      await page.clipboard(copied);
    } catch {
      page.toast('The prompts could not be put on the clipboard; no state was changed.');
      return;
    }
    if (thenProcessing && !locked) {
      const next = changedEntries(now.current, on, { state: 'processing' });
      write(next, 'Copy + Set state to Processing');
      pickAt(next, on);
      page.toast(`Copied ${prompts(said)}, now Processing`);
    } else page.toast(`Copied ${prompts(said)}`);
  };

  /* ---- selecting ---- */
  const click = (entry: Entry, event: MouseEvent): void => {
    const keys = shown.map(one => one.key);
    if (event.shiftKey && anchor.current && keys.includes(anchor.current)) {
      const [a, b] = [keys.indexOf(anchor.current), keys.indexOf(entry.key)].sort((x, y) => x - y);
      select(keys.slice(a, b + 1));
      return;
    }
    if (event.ctrlKey || event.metaKey) {
      select(selected.includes(entry.key) ? selected.filter(key => key !== entry.key) : [...selected, entry.key]);
    } else select([entry.key]);
    anchor.current = entry.key;
  };

  /* Collaborate, where the page offers it, at the end of a context menu */
  const collaborateEntry = (): ('-' | MenuEntry)[] => {
    const entry = together?.offer();
    return entry ? ['-', entry] : [];
  };
  /* the context menu of the queue outside its rows: Collaborate, where the page offers it; in a field the browser's own */
  const menuOfQueue = (event: MouseEvent): void => {
    const target = event.target as Element | null;
    if (target?.closest('input,textarea,select,.pq-row')) return;
    const entry = together?.offer();
    if (!entry) return;
    event.preventDefault();
    page.menu([entry], event.clientX, event.clientY);
  };

  /* the context menu of a row: on what is selected where the row is, and on the row alone where it is not */
  const menuOf = (entry: Entry, event: MouseEvent): void => {
    event.preventDefault();
    const on = selected.includes(entry.key) && picked.length ? ats : [entry.at];
    if (!selected.includes(entry.key)) {
      select([entry.key]);
      anchor.current = entry.key;
    }
    const why = page.locked ?? undefined;
    const first = Math.min(...on);
    const last = Math.max(...on);
    page.menu(
      [
        { label: 'Copy', shortcut: 'Ctrl+C', icon: 'copy', action: () => void copy(on) },
        {
          label: 'Copy + Set state to "Processing"',
          icon: 'clipboard',
          disabled: why,
          action: () => void copy(on, true),
        },
        {
          label: 'Set state',
          icon: 'check',
          disabled: why,
          submenu: STATES.map(state => ({
            label: STATE_NAMES[state],
            icon: LOOKS[state].icon,
            action: () => setState(on, state),
          })),
        },
        '-',
        { label: 'Add entry above', disabled: why, action: () => add(first, queue.entries[first]?.type ?? '') },
        {
          label: 'Add entry below',
          shortcut: 'Ctrl+Enter',
          disabled: why,
          action: () => add(last + 1 < queue.entries.length ? last + 1 : undefined, queue.entries[last]?.type ?? ''),
        },
        '-',
        { label: 'Move up', shortcut: 'Alt+↑', disabled: why ?? first === 0, action: () => move(on, -1) },
        {
          label: 'Move down',
          shortcut: 'Alt+↓',
          disabled: why ?? last === queue.entries.length - 1,
          action: () => move(on, 1),
        },
        '-',
        { label: 'Delete', shortcut: 'Delete', disabled: why, action: () => remove(on) },
        ...collaborateEntry(),
      ],
      event.clientX,
      event.clientY,
    );
  };

  /* the Edit menu and its keys, while the queue shows */
  const editsRef = useRef<() => Edits>(() => ({}));
  editsRef.current = (): Edits => ({
    copy: ats.length ? () => void copy(ats) : 'Select the entries to copy',
    selectAll: () => select(shown.map(entry => entry.key)),
    remove: page.locked ?? (ats.length ? () => remove(ats) : 'Select the entries to delete'),
  });
  /* taken again with every drawing: the page lets go of what a document took each time it draws it, as when the
     storage tells of a change, while this view stays as it is */
  useLayoutEffect(() => page.edits(() => editsRef.current()));

  /* the prompt of a new entry takes the caret once it is drawn */
  useLayoutEffect(() => {
    if (!caret) return;
    const area = list.current?.querySelector<HTMLTextAreaElement>(`[data-key="${CSS.escape(caret)}"] .pq-prompt`);
    if (area) {
      area.focus();
      area.scrollIntoView({ block: 'nearest' });
    }
    caretTo('');
  }, [caret]);

  const keys = (event: KeyboardEvent): void => {
    if (typing(event.target)) {
      /* Ctrl+Enter adds an entry below the one typed in, Escape leaves the typing */
      if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) {
        event.preventDefault();
        /* what was typed is handed over first, so that the entry is added to the text that holds it */
        (event.target as HTMLElement).blur();
        const row = (event.target as HTMLElement).closest<HTMLElement>('[data-key]');
        const entry = queue.entries.find(one => one.key === row?.dataset.key);
        if (entry) add(entry.at + 1 < queue.entries.length ? entry.at + 1 : undefined, entry.type);
        else add();
      } else if (event.key === 'Escape') (event.target as HTMLElement).blur();
      return;
    }
    if (event.key === 'Escape') select([]);
    else if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) {
      const last = ats.at(-1);
      add(
        last !== undefined && last + 1 < queue.entries.length ? last + 1 : undefined,
        queue.entries[last ?? -1]?.type,
      );
    } else if (event.altKey && (event.key === 'ArrowUp' || event.key === 'ArrowDown'))
      move(ats, event.key === 'ArrowUp' ? -1 : 1);
    else if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
      const at = shown.findIndex(entry => entry.key === anchor.current);
      const next = shown[Math.max(0, Math.min(shown.length - 1, at + (event.key === 'ArrowUp' ? -1 : 1)))];
      if (next) {
        select([next.key]);
        anchor.current = next.key;
      }
    } else return;
    event.preventDefault();
  };
  /* text pasted where nothing is typed is a new entry under the selection, or at the end */
  const paste = (event: ClipboardEvent): void => {
    if (typing(event.target) || locked) return;
    const pasted = event.clipboardData?.getData('text/plain') ?? '';
    if (!pasted.trim()) return;
    event.preventDefault();
    const last = ats.at(-1);
    add(last !== undefined && last + 1 < queue.entries.length ? last + 1 : undefined, '', pasted);
  };

  /* ---- the filter ---- */
  const types = typesOf(queue);
  const addCondition = (on: FilterOn): void => {
    setFilter({ ...filter, conditions: [...filter.conditions, { on, operator: 'is', values: [] }] });
    edit(true);
  };
  const conditionMenu = (button: HTMLElement): void =>
    under(page, button, [
      { label: 'Type', icon: 'tagi', action: () => addCondition('type') },
      { label: 'Status', icon: 'check', action: () => addCondition('status') },
    ]);
  const headerMenu = (on: FilterOn, event: MouseEvent): void =>
    under(page, event.currentTarget as HTMLElement, [
      { label: `Filter by ${ON[on]}`, icon: 'filter', action: () => addCondition(on) },
    ]);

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
        aria-selected={on}
        data-key={entry.key}
        style={other ? `--av:var(--${other.colour})` : undefined}
        data-picked-by={other?.id}
        data-at={entry.at}
        data-state={entry.state}
        onMouseDown={event => {
          if (event.button === 0 && !typing(event.target) && !(event.target as Element).closest('button, .pq-md'))
            click(entry, event);
        }}
        onContextMenu={event => menuOf(entry, event)}
        onDragOver={event => {
          if (!dragged) return;
          event.preventDefault();
          overAt(entry.at);
        }}
        onDrop={event => {
          event.preventDefault();
          if (!dragged) return;
          const moved = movedBefore(now.current, dragged, entry.at);
          write(moved.text, 'Move');
          pickAt(moved.text, moved.ats);
          drag(null);
          overAt(null);
        }}
      >
        <span
          class="pq-grip"
          title={locked ? undefined : 'Drag to move'}
          draggable={!locked}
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
            if (locked) return;
            const on2 = selected.includes(entry.key) && ats.length ? ats : [entry.at];
            under(
              page,
              event.currentTarget,
              STATES.map(state => ({
                label: STATE_NAMES[state],
                icon: LOOKS[state].icon,
                action: () => setState(on2, state),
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
          commit={to => writeInPlace(changedEntry(now.current, entry.at, { type: to }), 'Change type')}
        />
        <div class="pq-cell">
          <Prompt
            readOnly={locked}
            value={entry.prompt}
            commit={to => writeInPlace(changedEntry(now.current, entry.at, { prompt: to }), 'Change prompt')}
          />
          {entry.extra ? <span class="pq-extra">{entry.extra}</span> : ''}
        </div>
      </div>
    );
  };

  /* the rows in the order of the file: the entries that show, and the notes where no filter leaves rows out */
  const rows = filtering(filter)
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
    <div class="tool pq" tabIndex={-1} onKeyDown={keys} onPaste={paste} onContextMenu={menuOfQueue}>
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
              onClick={() => unfold(!unfolded)}
            >
              {ico('chev')}
            </button>
            <Typed
              class="in pq-title"
              aria-label="Title"
              placeholder="Title"
              readOnly={locked}
              value={queue.title}
              commit={to => write(changedTitle(now.current, to), 'Rename queue')}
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
                set={to => write(changedField(now.current, name, to), `Change ${name.toLowerCase()}`)}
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
          {filter.conditions.map((condition, at) => (
            <FilterItem
              key={at}
              says="filter"
              at={at}
              icon="filter"
              words={saysOf(condition)}
              open={() => edit(true)}
              remove={() => setFilter({ ...filter, conditions: filter.conditions.filter((_, other) => other !== at) })}
              openTitle="Change the filter"
              removeTitle="Remove this condition"
            />
          ))}
          <span class="sp"></span>
          <span class="pq-count" data-count>
            {filtering(filter) ? `${shown.length} of ${queue.entries.length}` : entries(queue.entries.length)}
          </span>
          <button
            class={'ib' + (editing ? ' on' : '')}
            id="pq-filter"
            title="Filter by type and status"
            onClick={() => edit(!editing)}
          >
            {ico('filter')}
          </button>
          <FindBox
            id="pq-find"
            title="Search the prompts"
            search={filter.search}
            finding={finding}
            find={search => setFilter({ ...filter, search })}
            seek={seek}
          />
        </div>
        {editing ? (
          <div class="fb-editor pq-editor" data-editor="filter">
            <div class="fb-line">
              <b>Filter</b>
              <span class="sp"></span>
              <button class="ib" id="pq-filter-x" title="Close" onClick={() => edit(false)}>
                {ico('x')}
              </button>
            </div>
            <Conditions
              at=""
              match={filter.match}
              setMatch={match => setFilter({ ...filter, match })}
              adds={
                <>
                  <button class="lnk" data-add="condition" onClick={event => conditionMenu(event.currentTarget)}>
                    {ico('plus')}
                    Condition
                  </button>
                  {filtering(filter) ? (
                    <button class="lnk" data-clear onClick={() => setFilter({ ...NO_FILTER })}>
                      {ico('x')}
                      Clear
                    </button>
                  ) : (
                    ''
                  )}
                </>
              }
            >
              {filter.conditions.map((condition, at) => (
                <Condition
                  key={at}
                  at={at}
                  condition={condition}
                  types={types}
                  set={to =>
                    setFilter({
                      ...filter,
                      conditions: filter.conditions.map((one, other) => (other === at ? to : one)),
                    })
                  }
                  remove={() =>
                    setFilter({ ...filter, conditions: filter.conditions.filter((_, other) => other !== at) })
                  }
                />
              ))}
            </Conditions>
          </div>
        ) : (
          ''
        )}
        <div class="pq-list" role="grid" aria-multiselectable="true" aria-rowcount={shown.length}>
          <div class="pq-row pq-cols" role="row">
            <span></span>
            <button class="pq-col" title="Status" onClick={event => headerMenu('status', event)}>
              {ico('check')}
            </button>
            <button class="pq-col" onClick={event => headerMenu('type', event)}>
              Type
            </button>
            <span class="pq-col">Prompt</span>
          </div>
          {rows}
          {shownKeys.size === 0 && queue.entries.length ? <div class="pq-none">No entry matches the filter.</div> : ''}
          {queue.entries.length === 0 && !locked ? (
            <div class="pq-none" data-hint>
              Press Add entry or Ctrl+Enter to add your first prompt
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
                if (!dragged) return;
                event.preventDefault();
                overAt(-1);
              }}
              onDrop={event => {
                event.preventDefault();
                if (!dragged) return;
                const moved = movedBefore(now.current, dragged);
                write(moved.text, 'Move');
                pickAt(moved.text, moved.ats);
                drag(null);
                overAt(null);
              }}
            >
              <button class="lnk" id="pq-add" title="Ctrl+Enter" onClick={() => add()}>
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
