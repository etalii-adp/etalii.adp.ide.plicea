/* What the template dialog.tsx works out without markup: its types, its constants and its helpers. The template
   holds only what is drawn. */
import type { LevelChoice, SettingRow, SettingsActions, SettingsSection, SettingsShown, ToolGroup } from './use-fetch';
import { toolFound } from './tool-words';
import { found } from './search';
import { useState } from 'preact/hooks';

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
