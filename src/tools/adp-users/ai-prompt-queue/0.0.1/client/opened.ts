import {
  type Doing,
  type Edits,
  type Item,
  type MenuEntry,
  type Presence,
  type Tool,
  type ToolHost,
  draw,
} from '../../../../../core/client/common/tool/kit';
import { type RefObject, type VNode, h } from 'preact';
import type { PromptQueueDocument } from '../document';
import { type QueueFilter, filterOf, widthOf } from './filter';
import type { EntryState } from './queue';
import { shortGuidOf } from '../../../../../core/platform/ids';
import { type Dispatch, type StateUpdater, useState } from 'preact/hooks';
import { ignored } from '../../../../../core/log';

const takes = (host: ToolHost, what: () => Edits): void => {
  try {
    host.shell.edits.takes(what);
  } catch (error) {
    /* a page without an Edit menu, as a shared view is, has the context menu alone */ ignored(
      'ai-prompt-queue/opened',
    )(error);
  }
};

const togetherOf = (host: ToolHost, item: Item): Together => ({
  offer: () => host.collaboration.offer(item),
  presence: () => host.collaboration.presence(item),
  watch: changed => host.collaboration.watch(item, changed),
  report: what => {
    host.collaboration.report(item, what);
  },
  follow: id => {
    host.collaboration.follow(item, id);
  },
});

/* the names the tab and search, and the width of the Type column, of a queue are kept under in this browser */
const LOOK = (id: string): string => `prompt-queue-filter-${id}`;

const WIDTH = (id: string): string => `prompt-queue-type-width-${id}`;

/* the tool, drawn with the components of its template (opened.tsx), which hands them in */
export const viewWith =
  ({ QueueView }: { QueueView: (props: QueuePage) => VNode }): Tool =>
  (area, item, host) => {
    const doc = host.hierarchy.doc<PromptQueueDocument>(item);
    if (doc === undefined) {
      host.shell.waiting(area, item);
      return;
    }
    draw(
      area,
      h(QueueView, {
        key: item.id,
        text: typeof doc === 'string' ? doc : '',
        locked: host.hierarchy.lockedWhy(item) ?? host.hierarchy.unwritable(item),
        write: (text, label, from) => void host.shell.editSeveral(() => [{ item, doc: text, from }], label),
        undo: redo => {
          host.shell.undo(redo);
        },
        menu: host.shell.menu,
        toast: message => {
          host.shell.toast(message);
        },
        failed: message => {
          host.problems.failed(item, message);
        },
        clipboard: text => navigator.clipboard.writeText(text),
        kept: filterOf(host.shell.looked(LOOK(item.id))),
        keep: filter => {
          host.shell.look(
            LOOK(item.id),
            filter.tab !== 'all' || filter.search || filter.sort !== 'none' ? filter : null,
          );
        },
        typeWidth: widthOf(host.shell.looked(WIDTH(item.id))),
        keepTypeWidth: width => {
          host.shell.look(WIDTH(item.id), width);
        },
        edits: what => {
          takes(host, what);
        },
        together: togetherOf(host, item),
      }),
    );
  };

/* what the page hands the view: the text it shows, how it writes and keeps, and what it asks of the page */
export interface QueuePage {
  text: string;
  /* why the queue cannot be changed, or nothing */
  locked: string | null;
  write: (text: string, label: string, from: string) => void;
  /* takes the last change back, or makes it again, as Undo and Redo of the page do */
  undo: (redo: boolean) => void;
  menu: (items: MenuEntry[], x: number, y: number) => void;
  toast: (message: string) => void;
  /* what failed of what was done, listed in the Problems */
  failed: (message: string) => void;
  clipboard: (text: string) => Promise<void>;
  /* the tab and the search as this browser kept them for the queue, and keeping them */
  kept: QueueFilter;
  keep: (filter: QueueFilter) => void;
  /* the width of the Type column as this browser kept it for the queue, or nothing for the width it has at first, and
     keeping it */
  typeWidth: number | null;
  keepTypeWidth: (width: number | null) => void;
  /* says what the Edit menu and its keys do while the queue shows */
  edits: (edits: () => Edits) => void;
  /* the collaboration on the queue, where the page offers one (spec 102) */
  together?: Together;
}

/* what the page offers of a collaboration on the queue: the entry "Collaborate" of its context menu, what the others
   are doing, and telling them what this page does */
export interface Together {
  offer: () => MenuEntry | null;
  presence: () => Presence | null;
  watch: (changed: () => void) => () => void;
  report: (what: Doing) => void;
  follow: (id: string | null) => void;
}

/* the icon, the colour and the name of each state */
export const LOOKS: Record<EntryState, { icon: string; colour: string }> = {
  prepared: { icon: 'clock', colour: 'c-muted' },
  processing: { icon: 'play', colour: 'c-orange' },
  processed: { icon: 'check', colour: 'c-green' },
};

/* What names an entry to the others where the queue is shared: its key, which is read alike from alike texts, made
   into a ShortGuid (src/core/platform/ids.ts). */
export const sharedId = (key: string): string => shortGuidOf(`prompt-queue/${key}`);

export const NOT_MOVED = 'The rows are sorted by type: press Type to put them in the order of the file, then move them';

export const SORTS = { none: '', asc: ' ↑', desc: ' ↓' } as const;

export const prompts = (count: number): string => `${count} ${count === 1 ? 'prompt' : 'prompts'}`;

export const entries = (count: number): string => `${count} ${count === 1 ? 'entry' : 'entries'}`;

/* a text area as high as the lines it holds */
export const grown = (area: HTMLTextAreaElement | null): void => {
  if (!area) {
    return;
  }
  area.style.height = 'auto';
  area.style.height = `${area.scrollHeight + 2}px`;
};

/* Undo or Redo asked in a field: Ctrl+Z, Ctrl+Y and Ctrl+Shift+Z, as the page has them, and the browser's own history
   steps. The answer is whether it is Redo, or nothing where it is neither. */
export const historyKey = (event: KeyboardEvent): boolean | undefined => {
  if (event.altKey || !(event.ctrlKey || event.metaKey)) {
    return undefined;
  }
  const key = event.key.toLowerCase();
  return key === 'y' || (key === 'z' && event.shiftKey) ? true : key === 'z' ? false : undefined;
};

export const historyStep = (event: InputEvent): boolean | undefined =>
  event.inputType === 'historyRedo' ? true : event.inputType === 'historyUndo' ? false : undefined;

/* whether a key was pressed while text is typed, where it belongs to the typing */
export const typing = (target: EventTarget | null): boolean =>
  target instanceof HTMLInputElement ||
  target instanceof HTMLTextAreaElement ||
  target instanceof HTMLSelectElement ||
  (target instanceof HTMLElement && target.isContentEditable);

/* the menu under a button */
export const under = (page: QueuePage, button: HTMLElement, items: MenuEntry[]): void => {
  const box = button.getBoundingClientRect();
  page.menu(items, box.left, box.bottom + 3);
};

/* what Typed is drawn with (useTyped) */
export interface DrawnTyped {
  draft: string | null;
  typeIn: Dispatch<StateUpdater<string | null>>;
  done: (to: string) => void;
  steps: { onKeyDown: (event: KeyboardEvent) => void; onBeforeInput: (event: InputEvent) => void };
  value: string;
  many: boolean | undefined;
  field: RefObject<HTMLTextAreaElement | null> | undefined;
  rest: {
    class: string;
    readOnly: boolean;
    placeholder?: string;
    'aria-label'?: string;
    'data-field'?: string;
    rows?: number | undefined;
  };
}

/* what Typed shows and what its events do, worked out before it is drawn */
export function useTyped({
  value,
  many,
  commit,
  undo,
  field,
  ...rest
}: {
  value: string;
  many?: boolean | undefined;
  commit: (to: string) => void;
  undo: (redo: boolean) => void;
  /* where the field of several lines is kept, for who puts the caret in it */
  field?: RefObject<HTMLTextAreaElement | null>;
  class: string;
  readOnly: boolean;
  placeholder?: string;
  'aria-label'?: string;
  'data-field'?: string;
  rows?: number | undefined;
}): DrawnTyped {
  const [draft, typeIn] = useState<string | null>(null);
  const done = (to: string): void => {
    typeIn(null);
    if (to !== value) {
      commit(to);
    }
  };
  const step = (event: Event, redo: boolean | undefined): void => {
    if (redo === undefined) {
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    if (rest.readOnly) {
      return;
    }
    done((event.currentTarget as HTMLInputElement | HTMLTextAreaElement).value);
    undo(redo);
  };
  const steps = {
    onKeyDown: (event: KeyboardEvent): void => {
      step(event, historyKey(event));
    },
    onBeforeInput: (event: InputEvent): void => {
      step(event, historyStep(event));
    },
  };
  return { draft, typeIn, done, steps, value, many, field, rest };
}
