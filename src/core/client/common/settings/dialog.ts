/* What the template dialog.tsx works out without markup: its types, its constants and its helpers. The template
   holds only what is drawn. */
import type { DrawnSetting, EntryColumn } from '../../contract/types';
import type { ComponentChild, ComponentType } from 'preact';
import { found } from './search';
import { toolFound, type FoundBy } from './tool-words';
import { useEffect, useState } from 'preact/hooks';

/* a setting as a row of a page: what holds of it, the level that says so, what the level changes are kept at sets of
   it, and the other commands that have the same key, for a key */
export interface SettingRow {
  key: string;
  label: string;
  /* what the setting is for, said in a tooltip beside its name */
  about?: string;
  /* an action is a button that does something now and keeps no value, as Reload of the Tools page */
  kind: 'choice' | 'toggle' | 'key' | 'text' | 'secret' | 'lines' | 'prose' | 'entries' | 'button' | 'drawn';
  options?: ReadonlyArray<readonly [string, string]>;
  /* what a text field shows where it is left empty */
  placeholder?: string;
  /* of a list of entries (entries.tsx): the columns of each entry, what a secret of an entry is kept by before its
     column and id, and the secrets of its entries that you or the host instance hold */
  columns?: readonly EntryColumn[];
  secretsAs?: string;
  secretsSet?: readonly string[];
  /* why the secrets of its entries cannot be kept here, where they cannot */
  secretsLocked?: string;
  /* what a setting its tool draws itself is drawn by, below its row, and whether it can be set while the tool is off */
  draws?: ComponentType<DrawnSetting>;
  whileOff?: true;
  value: string | boolean;
  from: string;
  /* whether the level that is chosen sets it, so that it can be taken away there */
  setHere: boolean;
  clashes: readonly string[];
  /* the key of the setting whose row it is drawn on, where it has no row of its own */
  besideOf?: string;
  /* the setting drawn on this row beside its own field, as a tool's version beside whether it is used */
  beside?: SettingRow;
  /* the key of the setting whose row it is drawn at the foot of, where it has no row of its own */
  belowOf?: string;
  /* the button drawn at the foot of this row, as Reload under the tool locations */
  below?: SettingRow;
  /* the key of the row it is drawn under, in that row's panel, where it has no row of its own on the page */
  under?: string;
  /* the settings drawn under this row, folded until the row is opened: a tool's settings panel under its row of
     Tools */
  panel?: readonly SettingRow[];
  /* shown only while the row of this key holds one of these values */
  shownWhen?: { readonly key: string; readonly is: readonly string[] };
  /* why the level that is chosen cannot set it, where it cannot: its field is then not to be changed */
  locked?: string;
  /* what the row says below its field, as that it is not used while another connection is chosen: a state, not a
     description, so it stays in sight */
  note?: string;
  /* what a tooltip on the row's name says, as the tools a tool depends on, one to a line */
  tip?: string;
  /* the tag of the row's tool, shown beside its name */
  tag?: Tag;
  /* what a tool's row is found by in the Structured view of Tools, which alone hands it: the row then shows it */
  foundBy?: FoundBy;
  /* what its tool is asked to say what it comes to where the program runs, with the tool's settings as the dialog holds
     them: the row says the answer below its field */
  found?: FoundAsked;
}

/* a word shown as a tag beside a name, as "showcase", and what its tooltip says */
export interface Tag {
  readonly name: string;
  readonly about: string;
}

/* a setting whose tool says what it comes to, as the program a path leads to and its version (ToolSetting.found) */
export interface FoundAsked {
  readonly tool: string;
  readonly key: string;
  readonly settings: Readonly<Record<string, string | boolean>>;
}

/* what the row says where nothing sets it, and where only the default does */
export const NOT_SET_FROM = 'Not set';

/* a level the changes can be kept at: its name, where it is kept, and why it cannot be written here, where it cannot */
export interface LevelChoice {
  id: string;
  name: string;
  where: string;
  locked: string;
}

/* A page that draws its fields itself and keeps them in its own way, not at a level: what the field that searches
   finds it by (the names of its fields), what it says above its fields, where it is kept included, and the fields.
   Its name is said once: by the heading of the dialog on its page, and by a heading of its own while the field searches. Its fields stay in the
   dialog while another page is shown, so that OK reads them wherever the dialog is. */
export interface SettingsSection {
  page: string;
  words: readonly string[];
  /* what the page is about, said in a tooltip beside its name */
  about: string;
  content: ComponentChild;
}

/* a category of the tools, which is what a person wants to do, with its tools (structured.ts) */
export interface ToolGroup {
  readonly id: string;
  readonly name: string;
  readonly about: string;
  readonly rows: readonly SettingRow[];
  /* how many of its tools are used */
  readonly on: number;
}

export interface SettingsShown {
  pages: readonly string[];
  page: string;
  /* what the page is about, said in a tooltip beside its name */
  about: string;
  sought: string;
  levels: readonly LevelChoice[];
  level: string;
  rows: ReadonlyArray<SettingRow & { page: string }>;
  sections: readonly SettingsSection[];
  /* the page whose tools show in a page for each category below it, as the Tools in the Structured view, and those
     categories */
  structured?: { readonly page: string; readonly categories: readonly ToolGroup[] };
  /* the category of that page that is shown, by its id; the page itself where none is, or no tool is in it any more */
  category?: string;
}

export interface SettingsActions {
  /* goes to a page, or to the page of a category below it */
  page: (page: string, category?: string) => void;
  seek: (text: string) => void;
  level: (level: string) => void;
  /* changes a setting at the level that is chosen; undefined takes it away there */
  change: (key: string, value: string | boolean | undefined) => void;
  /* a key that was pressed in the field of a command's key, as the Keymap writes it */
  record: (event: KeyboardEvent) => string;
  /* does what the button of an action does, by its key: answers once it is done */
  act: (key: string) => Promise<void> | void;
  /* asks what a setting comes to where the program runs, in words, and whether it works */
  found: (asked: FoundAsked) => Promise<FoundAnswer>;
  /* has the tool put right what is wrong with a setting, as it offered: the value the setting takes then */
  fetch: (asked: FoundAsked, progress?: (done: number, of: number) => void) => Promise<string>;
  /* ends a fetch that runs, as the person asked */
  cancelFetch?: (asked: FoundAsked) => Promise<void>;
  /* takes away the program a setting names, where its tool fetched it */
  remove?: (asked: FoundAsked) => Promise<void>;
}
/* what a setting comes to: in words, whether it works, and what its tool offers to do where it does not, as the words
   of a button ("Download and install") */
export interface FoundAnswer {
  readonly said: string;
  readonly ok: boolean;
  readonly fetches?: string;
  /* true where the setting names a program its tool fetched, which can be taken away again */
  readonly removes?: boolean;
}

/* What a setting comes to where the program runs: asked when its row is drawn and again whenever a setting of its tool
   changes. Nothing is said while the first answer is awaited, and an answer to what is no longer asked is left. */
export function useFound({ asked, on }: { asked: FoundAsked; on: SettingsActions }): FoundAnswer | null {
  const [answer, setAnswer] = useState<FoundAnswer | null>(null);
  const key = JSON.stringify(asked);
  useEffect(() => {
    let current = true;
    on.found(asked).then(
      said => {
        if (current) {
          setAnswer(said);
        }
      },
      (error: unknown) => {
        if (current) {
          setAnswer({ said: error instanceof Error ? error.message : String(error), ok: false });
        }
      },
    );
    return () => {
      current = false;
    };
  }, [key]);
  return answer;
}

/* A button of an action, as Reload of the Tools page: while what it does runs, which may take a while (Reload builds
   the tools of a clone again), it says so with the infinity spark and the wait cursor, and cannot be pressed again. */
export function useActionButton({ row, on }: { row: SettingRow; on: SettingsActions }): {
  busy: boolean;
  press: () => void;
} {
  const [busy, setBusy] = useState(false);
  const press = (): void => {
    if (busy) {
      return;
    }
    setBusy(true);
    void Promise.resolve(on.act(row.key)).finally(() => {
      setBusy(false);
    });
  };
  return { busy, press };
}

/* The button of what a tool offers to do about a setting that does not work, as downloading and installing the program
   it names: while it is pressed the tool does it, the setting then takes the value the tool answers, at the level that
   is chosen, and what it comes to is asked again. Why it could not be done is said under the setting. */
export function useFetch({ row, asked, on }: { row: SettingRow; asked: FoundAsked; on: SettingsActions }): {
  busy: boolean;
  failed: string;
  percent: number | null;
  press: () => void;
  cancel: () => void;
  remove: () => void;
  cancels: boolean;
  removes: boolean;
} {
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState('');
  /* how far it is, in hundredths, once its tool said so */
  const [percent, setPercent] = useState<number | null>(null);
  const press = (): void => {
    if (busy) {
      return;
    }
    setBusy(true);
    setFailed('');
    setPercent(null);
    on.fetch(asked, (done, of) => {
      setPercent(of > 0 ? Math.min(100, Math.floor((done / of) * 100)) : null);
    })
      .then(
        value => {
          if (value) {
            on.change(row.key, value);
          }
        },
        (error: unknown) => {
          setFailed(error instanceof Error ? error.message : String(error));
        },
      )
      .finally(() => {
        setBusy(false);
        setPercent(null);
      });
  };
  const cancel = (): void => {
    void on.cancelFetch?.(asked);
  };
  /* takes the program the tool fetched away, and with it the setting's value */
  const remove = (): void => {
    if (busy || !on.remove) {
      return;
    }
    setBusy(true);
    setFailed('');
    on.remove(asked)
      .then(
        () => {
          on.change(row.key, '');
        },
        (error: unknown) => {
          setFailed(error instanceof Error ? error.message : String(error));
        },
      )
      .finally(() => {
        setBusy(false);
      });
  };
  return { busy, failed, percent, press, cancel, remove, cancels: !!on.cancelFetch, removes: !!on.remove };
}

/* Puts each row that goes under another in that row's panel, in the order the rows come in; a row whose row is not
   shown stays a row of its own. */
export function withPanels<Row extends SettingRow>(rows: readonly Row[]): Row[] {
  const keys = new Set(rows.map(row => row.key));
  const goesUnder = (row: Row): boolean => !!row.under && row.under !== row.key && keys.has(row.under);
  const values = new Map(rows.map(row => [row.key, String(row.value)] as const));
  /* a row shown only while another holds one of some values is left out while it does not */
  const hidden = (row: Row): boolean =>
    !!row.shownWhen && !row.shownWhen.is.includes(values.get(row.shownWhen.key) ?? '');
  return rows
    .filter(row => !goesUnder(row) && !hidden(row))
    .map(row => {
      const panel = rows.filter(one => goesUnder(one) && one.under === row.key && !hidden(one));
      return panel.length ? { ...row, panel } : row;
    });
}

/* whether a row is found by what is typed in the field that searches: by its own words, or by those of a setting in its
   panel */
export const rowFound = (sought: string, row: SettingRow & { page?: string }): boolean =>
  (!!row.foundBy && toolFound(sought, row)) ||
  found(sought, [
    row.label,
    ...(row.page ? [row.page] : []),
    ...(row.about ? [row.about] : []),
    ...(row.tag ? [row.tag.name] : []),
    ...(row.beside ? [row.beside.label] : []),
  ]);

/* whether a secret is held: what holds of it is true where a level holds it, and what was typed where it waits for OK */
export const secretSet = (row: SettingRow): boolean =>
  row.value === true || (typeof row.value === 'string' && !!row.value);

/* how a row shows the panel under it: open, folded, or none, with room kept for the button that opens one where other
   rows of the page have a panel, so that their names line up */
export type Fold = 'open' | 'folded' | 'none';

/* what LevelPicker shows and what its events do, worked out before it is drawn */
export function useLevelPicker({
  levels,
  level,
  choose,
}: {
  levels: readonly LevelChoice[];
  level: string;
  choose: (level: string) => void;
}): {
  chosen: LevelChoice | undefined;
  levels: readonly LevelChoice[];
  level: string;
  choose: (level: string) => void;
} {
  const chosen = levels.find(one => one.id === level);
  return { chosen, levels, level, choose };
}

/* what SettingsDialog is drawn with (useSettingsDialog) */
export interface DrawnSettingsDialog {
  level: LevelChoice | undefined;
  seeking: boolean;
  rows: Array<SettingRow & { page: string }>;
  foldOf: (row: SettingRow) => Fold;
  toggle: (key: string) => void;
  sections: SettingsSection[];
  own: boolean;
  /* the category that is shown, where the page of one is */
  category: ToolGroup | undefined;
  /* whether the structured page itself is shown, which keeps what is no category's */
  places: boolean;
  shown: SettingsShown;
  on: SettingsActions;
}

/* what SettingsDialog shows and what its events do, worked out before it is drawn */
export function useSettingsDialog({ shown, on }: { shown: SettingsShown; on: SettingsActions }): DrawnSettingsDialog {
  const level = shown.levels.find(one => one.id === shown.level);
  const seeking = !!shown.sought;
  /* the rows whose panel is open: none until one is opened; while the field searches, every panel with a setting it
     finds, and that of the one row it finds */
  const [opened, open] = useState<ReadonlySet<string>>(new Set());
  /* what the dialog's own field finds is listed as on every page */
  const structured = !seeking && shown.page === shown.structured?.page ? shown.structured : undefined;
  const category = structured?.categories.find(one => one.id === shown.category);
  const places = !!structured && !category;
  const rows = seeking
    ? shown.rows.filter(
        row => rowFound(shown.sought, row) || (row.panel ?? []).some(one => rowFound(shown.sought, one)),
      )
    : shown.rows.filter(row => row.page === shown.page && !(places && row.foundBy));
  /* a row with no panel has no button before its name, so its name starts where the button of a row with one does */
  const foldOf = (row: SettingRow): Fold =>
    !row.panel?.length
      ? 'none'
      : opened.has(row.key) || (seeking && (rows.length === 1 || row.panel.some(one => rowFound(shown.sought, one))))
        ? 'open'
        : 'folded';
  const toggle = (key: string): void => {
    open(now => {
      const next = new Set(now);
      if (!next.delete(key)) {
        next.add(key);
      }
      return next;
    });
  };
  /* the pages of their own that are shown: the one that is chosen, or, while the field searches, each it finds */
  const sections = shown.sections.filter(section =>
    seeking ? found(shown.sought, [section.page, ...section.words]) : section.page === shown.page,
  );
  /* where only pages of their own are shown, no level is chosen: each keeps its fields in its own way */
  const own = sections.length > 0 && !rows.length;
  return { level, seeking, rows, foldOf, toggle, sections, own, category, places, shown, on };
}

/* what SettingRowShown is drawn with (useSettingRowShown) */
export interface DrawnSettingRowShown {
  row: SettingRow;
  on: SettingsActions;
  levelName: string;
  order: readonly string[];
  fold: Fold;
  toggle: (() => void) | undefined;
  off: boolean;
  quiet: boolean;
  beside: SettingRow | undefined;
  all: SettingRow[];
  from: string;
  here: SettingRow[];
  panel: readonly SettingRow[];
  shownInPanel: readonly SettingRow[];
  switchedOff: boolean;
  panelLocked: string[];
}

/* what SettingRowShown shows and what its events do, worked out before it is drawn */
export function useSettingRowShown({
  row,
  on,
  levelName,
  order = [],
  fold = 'none',
  toggle,
  off = false,
  sought = '',
  quiet = false,
}: {
  row: SettingRow;
  on: SettingsActions;
  levelName: string;
  /* the names of the levels, from the least specific to the most */
  order?: readonly string[];
  fold?: Fold;
  /* opens or folds the panel under the row */
  toggle?: () => void;
  /* whether its fields are not to be changed, as the settings of a tool that is switched off */
  off?: boolean;
  /* what the field that searches holds: the panel then shows the settings it finds, or all where the row itself is found */
  sought?: string;
  /* whether why it cannot be set here is said by the warning beside its tool's name instead of under the row */
  quiet?: boolean;
}): DrawnSettingRowShown {
  const beside = row.beside;
  /* the settings of the row, and the level that says each; the row says the more specific of the levels where they
     differ, and its title says both */
  const all = beside ? [row, beside] : [row];
  const from = all
    .map(one => one.from)
    .reduce((most, one) => (order.indexOf(one) > order.indexOf(most) ? one : most), row.from);
  const here = all.filter(one => one.setHere);
  const panel = row.panel ?? [];
  const shownInPanel = sought && !rowFound(sought, row) ? panel.filter(one => rowFound(sought, one)) : panel;
  /* a tool that is switched off has neither a version nor settings to choose */
  const switchedOff = row.kind === 'toggle' && row.value !== true;
  /* why settings of the panel cannot be set at the level chosen: said once, as a warning beside the tool's name, and
     not under each of them */
  const panelLocked = [...new Set(panel.map(one => one.locked).filter((one): one is string => !!one))];
  return {
    row,
    on,
    levelName,
    order,
    fold,
    toggle,
    off,
    quiet,
    beside,
    all,
    from,
    here,
    panel,
    shownInPanel,
    switchedOff,
    panelLocked,
  };
}
