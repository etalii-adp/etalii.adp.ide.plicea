/* What the template columns.tsx works out without markup: its types, its constants and its helpers. The template
   holds only what is drawn. */
import type { Dispatch, StateUpdater } from 'preact/hooks';
import type { LinkableDocument } from '../../../../../../core/client/portal/tool/kit';
import type { Related } from '../parts';
import { type DeepReadonly, $, follow } from '../../../../../../core/client/portal/tool/kit';
import {
  type KnowledgeTableDocument,
  type TableProperty,
  type TableView,
  type TablePropertyKind,
  type TableCalculation,
  PROJECT,
} from '../../document';
import { PLAIN, addProperty, moveProperty, renameProperty } from '../../format/operations/properties';
import { NARROWEST, moveColumn, setColumn } from '../../format/operations/groups-and-columns';
import type { Outcome } from '../../format/operations/views-and-filters';
import { createRelation } from '../../format/operations/rows';
import type { Of, TableShown } from '../parts';
import { useState, useEffect } from 'preact/hooks';
import type { Linked } from '../linked';
import { rollupSources, rollupShows, rollupCalculations } from '../rollup';
import { nth, present } from '../../../../../../core/platform/present';
import { ignored } from '../../../../../../core/log';

export type Doc = DeepReadonly<KnowledgeTableDocument>;

export type Property = DeepReadonly<TableProperty>;

type View = DeepReadonly<TableView>;

/* the types a property is of: the nine of the Knowledge designer, and the rollup */
export const EVERY_TYPE: readonly TablePropertyKind[] = [
  'text',
  'number',
  'checkbox',
  'date',
  'dateTime',
  'time',
  'selection',
  'multipleSelection',
  'relation',
  'rollup',
];

/* the types the menu of a column changes it to: a relation is made with the table it names rows of, and a rollup with
   what it fetches */
export const CHANGED_TO = EVERY_TYPE.filter(type => type !== 'relation' && type !== 'rollup');

/* the colours an option is given, the plain one first, and what each is called */
export const PALETTE: ReadonlyArray<readonly [string, string]> = [
  [PLAIN, 'Default'],
  ['orange', 'Orange'],
  ['yellow', 'Yellow'],
  ['green', 'Green'],
  ['blue', 'Blue'],
  ['purple', 'Purple'],
  ['red', 'Red'],
  ['teal', 'Teal'],
];

export const selects = (property: Property): boolean =>
  property.type === 'selection' || property.type === 'multipleSelection';

/* ---- how a column is drawn ---- */

/* How the cells of a column are drawn in a view: as wide as the view says, wrapped where it says so, and kept in
   sight where the view freezes the columns up to it. frozen is its place among the frozen ones. */
export interface ColumnLook {
  class: string;
  style: Record<string, string> | undefined;
  frozen: number | undefined;
}

/* How each column of a view of a knowledge table looks: its width, whether it is frozen, and where it is. */
export function looksOf(view: View, properties: readonly Property[]): (property: Property) => ColumnLook {
  const upTo = properties.findIndex(one => one.id === view.freeze);
  return property => {
    const column = view.columns?.find(one => one.property === property.id);
    const at = properties.indexOf(property);
    const frozen = at <= upTo ? at : undefined;
    const width = column?.width ? `${Math.max(NARROWEST, column.width)}px` : undefined;
    const style = {
      ...(width ? { width, minWidth: width, maxWidth: width } : {}),
      ...(frozen === undefined ? {} : { left: `var(--km-left-${frozen})` }),
    };
    return {
      class:
        (width ? ' sized' : '') +
        (column?.wrap ? ' wraps' : '') +
        (frozen === undefined ? '' : ' km-frozen') +
        (frozen === upTo ? ' km-edge' : ''),
      style: Object.keys(style).length ? style : undefined,
      frozen,
    };
  };
}

/* Says how far from the left each frozen column of a sheet stays: as far as the frozen ones before it are wide. */
export function placeFrozen(sheet: HTMLElement | null): void {
  let left = 0;
  sheet?.querySelectorAll<HTMLElement>('thead th.km-frozen').forEach((head, i) => {
    sheet.style.setProperty(`--km-left-${i}`, `${left}px`);
    left += head.getBoundingClientRect().width;
  });
}

/* what a relation was asked, as the dialog holds it */
export const relationIn = (
  form: HTMLElement,
): { target: string | undefined; limit: 'one' | undefined; shows: string | undefined } => ({
  target: $<HTMLSelectElement>('#kp-table', form).value || undefined,
  limit: $<HTMLSelectElement>('#kp-limit', form).value === 'one' ? 'one' : undefined,
  shows: $<HTMLSelectElement>('#kp-by', form).value || undefined,
});

/* what a rollup was asked, as the dialog holds it */
export const rollupIn = (
  form: HTMLElement,
): { via: string; shows: string; nameFrom: string; calculate: TableCalculation | '' } => ({
  nameFrom: form.querySelector<HTMLSelectElement>('#kp-named')?.value ?? '',
  via: $<HTMLSelectElement>('#kp-via', form).value,
  shows: $<HTMLInputElement | HTMLSelectElement>('#kp-shows', form).value.trim(),
  calculate: $<HTMLSelectElement>('#kp-calculate', form).value as TableCalculation | '',
});

/* A new property where the view shows it: after the column to its left, first where it has none to its left (null),
   or last (undefined). Among the properties of the table it comes after that one too, and a view that lists its
   columns is told where it goes. */
export function insert(
  table: KnowledgeTableDocument,
  view: string,
  name: string,
  type: TablePropertyKind,
  after: string | null | undefined,
  relation?: { target: string | undefined; limit: 'one' | undefined; shows: string | undefined },
  own?: string,
): Outcome {
  const added = relation
    ? createRelation(table, name, {
        target: relation.target === own ? undefined : relation.target,
        limit: relation.limit,
        shows: relation.shows,
        after: after ?? undefined,
      })
    : addProperty(table, name, type, after ?? undefined);
  if (!added.made) {
    return added;
  }
  if (after === null) {
    moveProperty(table, added.made);
  }
  if (after !== undefined) {
    moveColumn(table, view, added.made, after ?? undefined);
  }
  return added;
}

/* what was made, unless what is done after it is refused */
export const orAdded = (then: Outcome, added: Outcome): Outcome => (then.refused ? then : added);

/* ---- the headers ---- */

/* the view of a table that is being changed, by its id */
export const viewIn = (table: KnowledgeTableDocument, id: string): TableView | undefined =>
  table.views.find(one => one.id === id);

/* The right border of a header is dragged: the column follows the pointer, never narrower than a column may be, and
   its width is written once, when the border is let go. */
export function resize(event: PointerEvent, { shown, view }: Of, property: string): void {
  const head = (event.currentTarget as HTMLElement).parentElement;
  const sheet = head?.closest('table');
  if (event.button !== 0 || !head || !sheet) {
    return;
  }
  event.stopPropagation();
  event.preventDefault();
  /* the cells of the column: its header, those of the rows, and those of the lines of the calculations */
  const cells = [
    ...sheet.querySelectorAll<HTMLElement>(
      `[data-col="${CSS.escape(property)}"], [data-sum="${CSS.escape(property)}"]`,
    ),
  ];
  const was = cells.map(cell => cell.getAttribute('style'));
  const from = head.getBoundingClientRect().width;
  let width = Math.round(from);
  const back = (): void => {
    cells.forEach((cell, i) => {
      const style = nth(was, i);
      if (style === null) {
        cell.removeAttribute('style');
      } else {
        cell.setAttribute('style', style);
      }
      cell.classList.toggle('sized', cell.dataset.sized === '1');
    });
  };
  follow(event, event.currentTarget as HTMLElement, {
    move(dx) {
      width = Math.max(NARROWEST, Math.round(from + dx));
      for (const cell of cells) {
        cell.style.width = cell.style.minWidth = cell.style.maxWidth = `${width}px`;
        cell.classList.add('sized');
      }
    },
    up() {
      if (width === Math.round(from)) {
        back();
      } else {
        shown.act(table => setColumn(table, view.id, property, { width }));
      }
    },
    cancel: back,
  });
}

/* what RelationAsked shows and what its events do, worked out before it is drawn */
export function useRelationAsked({ shown, of }: { shown: TableShown; of?: Property }): {
  target: string;
  setTarget: Dispatch<StateUpdater<string>>;
  offered: LinkableDocument[];
  known: boolean;
  named: Related;
  properties: readonly Property[];
  shown: TableShown;
  of: Property | undefined;
} {
  const [documents, read] = useState<Linked>(shown.linked);
  const [target, setTarget] = useState(of?.target ?? '');
  useEffect(() => {
    shown.host.links.documents().then(read).catch(ignored('knowledge-designer/columns'));
  }, []);
  const tables = new Set(shown.tables.map(one => one.id));
  const offered = documents.filter(one => one.itemId !== shown.item.id && !tables.has(one.itemId));
  const known = !target || target === PROJECT || tables.has(target) || offered.some(one => one.itemId === target);
  /* the table whose rows it names, and so the properties a row can be shown by */
  const named = shown.related({ ...(of ?? { id: '', name: '', type: 'relation' }), target: target || undefined });
  const properties = named.kind === 'rows' ? (named.doc?.properties ?? []) : [];
  return { target, setTarget, offered, known, named, properties, shown, of };
}

/* what RollupAsked is drawn with (useRollupAsked) */
export interface DrawnRollupAsked {
  doc: Doc;
  via: string;
  setVia: Dispatch<StateUpdater<string>>;
  showing: string;
  setShowing: Dispatch<StateUpdater<string>>;
  shows: ReadonlyArray<readonly [string, string]> | null;
  calculations: readonly TableCalculation[];
  shown: TableShown;
  of: Property | undefined;
}

/* what RollupAsked shows and what its events do, worked out before it is drawn */
export function useRollupAsked({ shown, of }: { shown: TableShown; of?: Property }): DrawnRollupAsked {
  const doc = present(shown.doc, 'shown.doc');
  const [via, setVia] = useState(of?.via ?? rollupSources(doc)[0]?.[0] ?? '');
  const [showing, setShowing] = useState(of?.via === via ? (of.shows ?? '') : '');
  const shows = rollupShows(doc, { via }, shown.reach);
  const calculations = rollupCalculations(
    doc,
    { ...(of ?? { id: '', name: '', type: 'rollup' }), via, shows: showing || undefined },
    shown.reach,
  );
  return { doc, via, setVia, showing, setShowing, shows, calculations, shown, of };
}

/* what NewProperty shows and what its events do, worked out before it is drawn */
export function useNewProperty({ shown }: { shown: TableShown }): {
  type: TablePropertyKind;
  setType: Dispatch<StateUpdater<TablePropertyKind>>;
  shown: TableShown;
} {
  const [type, setType] = useState<TablePropertyKind>(nth(EVERY_TYPE, 0));
  return { type, setType, shown };
}

/* what Headers is drawn with (useHeaders) */
export interface DrawnHeaders {
  picked: string;
  pick: (element: string) => void;
  locked: boolean;
  act: (by: (table: KnowledgeTableDocument) => Outcome, pick?: (after: Doc) => string) => void;
  of: Of;
  look: (property: Property) => ColumnLook;
  named: (id: string, field: HTMLInputElement, keep: boolean) => void;
  shown: TableShown;
  view: View;
  properties: readonly Property[];
  naming: string;
  open: { rename: (property: string) => void; options: (property: string) => void; filter: (property: string) => void };
  all: { on: boolean; select: (on: boolean) => void } | undefined;
}

/* what Headers shows and what its events do, worked out before it is drawn */
export function useHeaders({
  shown,
  doc,
  view,
  properties,
  naming,
  open,
  all,
}: Of & {
  properties: readonly Property[];
  /* the property that is being named, if one is */
  naming: string;
  open: { rename: (property: string) => void; options: (property: string) => void; filter: (property: string) => void };
  /* whether every row that shows is selected, and what selects them all or none; nothing in a table that cannot be
     changed */
  all?: { on: boolean; select: (on: boolean) => void } | undefined;
}): DrawnHeaders {
  const { picked, pick, locked, act } = shown;
  const of: Of = { shown, doc, view };
  const look = looksOf(view, properties);
  /* the name that was typed is the property's, unless it is left with Escape; it is asked once */
  const named = (id: string, field: HTMLInputElement, keep: boolean): void => {
    if (field.dataset.done) {
      return;
    }
    field.dataset.done = '1';
    open.rename('');
    if (keep) {
      act(table => renameProperty(table, id, field.value));
    }
  };
  return { picked, pick, locked, act, of, look, named, shown, view, properties, naming, open, all };
}

/* what Options is drawn with (useOptions) */
export interface DrawnOptions {
  shown: TableShown;
  doc: Doc;
  property: Property;
  act: (by: (table: KnowledgeTableDocument) => Outcome, pick?: (after: Doc) => string) => void;
  options: ReadonlyArray<{ readonly id: string; readonly name: string; readonly colour?: string }>;
}

/* what Options shows and what its events do, worked out before it is drawn */
export function useOptions({
  shown,
  doc,
  property,
}: {
  shown: TableShown;
  doc: Doc;
  property: Property;
}): DrawnOptions {
  const { act } = shown;
  const options = property.options ?? [];
  return { shown, doc, property, act, options };
}
