/* What the template opened.tsx draws of a data schema, worked out without markup: its fields, what each maps to, and what
   its events do. */
import type { RefObject, VNode } from 'preact';
import { useLayoutEffect, useRef } from 'preact/hooks';
import {
  followIds,
  toolBy,
  type DeepReadonly,
  type Item,
  type Shown,
  type Tool,
} from '../../../../../core/client/portal/tool/kit';
import { highlight } from '../../../../base/library-designers/0.0.1/client/public';
import { emptySchema, FIELD_TYPES, type SchemaDocument, type SchemaSettings } from '../document';
import {
  addField,
  fieldAt,
  fieldElement,
  fieldsOf,
  jsonSchema,
  removeFields,
  setField,
  type FieldChange,
} from '../format/operations';
import { mappingsOf } from './mappings';
import { fieldSheet } from './sheet';

/* a field as it is drawn, and what its controls do */
export interface DrawnField {
  element: string;
  name: string;
  type: string;
  required: boolean;
  constraint: string;
  mapsTo: string;
  /* whether no model defines what it maps to */
  lost: boolean;
  on: boolean;
  pick: () => void;
  set: (change: FieldChange) => void;
}
export interface DrawnSchema {
  /* the rows of the fields, in which the name of a field that was added is ready to be typed over */
  rows: RefObject<HTMLTableSectionElement | null>;
  /* the JSON Schema it stands for, in the colors of its code, where that is what shows */
  json: string | null;
  fields: readonly DrawnField[];
  settings: DeepReadonly<SchemaSettings>;
  setting: (setting: keyof SchemaSettings, value: string) => void;
  mappings: readonly string[];
  used: readonly Item[];
  add: () => void;
  remove: (at: number) => void;
}

/* puts the caret in the name of the field the person added, to give it one: there is a field more, and it is the one
   that was picked with it. One that somebody else added is not picked here, and takes no caret away. */
function useNamed(count: number, picked: string): RefObject<HTMLTableSectionElement | null> {
  const rows = useRef<HTMLTableSectionElement>(null);
  const was = useRef({ count, picked, more: false });
  useLayoutEffect(() => {
    const before = was.current;
    const more = count > before.count || (before.more && count === before.count);
    const named = more && !!picked && picked !== before.picked;
    was.current = { count, picked, more: more && !named };
    if (named) {
      const name = rows.current?.querySelector<HTMLInputElement>(`[data-el="${CSS.escape(picked)}"] [data-c="0"]`);
      name?.focus();
      name?.select();
    }
  }, [count, picked]);
  return rows;
}

/* what Schema shows and what its events do, worked out before it is drawn */
export function useSchema({ host, item, doc, shows, picked, pick, change }: Shown<SchemaDocument>): DrawnSchema {
  const held = doc ?? emptySchema();
  const chosen = new Set(picked.split(' '));
  const mappings = mappingsOf(host);
  const rows = useNamed(held.fields.length, picked);
  return {
    rows,
    json: shows === 'text' ? highlight(jsonSchema(item.name, held)) : null,
    fields: held.fields.map(([name, type, required, constraint, mapsTo], at) => {
      const element = fieldElement(at);
      return {
        element,
        name,
        type,
        required,
        constraint,
        mapsTo,
        lost: !!mapsTo && !mappings.waiting && !mappings.all.includes(mapsTo),
        on: chosen.has(element),
        pick: () => {
          if (!chosen.has(element)) {
            pick(element);
          }
        },
        set: to =>
          void change(now => {
            setField(now, at, to);
          }, element),
      };
    }),
    settings: held.settings,
    setting: (setting, value) =>
      void change(now => {
        now.settings[setting] = value.trim();
      }),
    mappings: mappings.all,
    used: (held.usedBy ?? []).map(host.hierarchy.byId).filter((found): found is Item => !!found),
    add: () => {
      let made = '';
      void change(
        now => {
          made = fieldElement(addField(now, 'string'));
        },
        () => made,
      );
    },
    remove: at =>
      void change(now => {
        removeFields(now, [fieldElement(at)]);
      }, ''),
  };
}

/* a list to choose from: what it offers, with what is chosen where the list lacks that */
export const offered = (list: readonly string[], value: string): readonly string[] => [...new Set([value, ...list])];

/* the tool, drawn with the component of its template (opened.tsx), which hands it in */
export const viewWith = (View: (shown: Shown<SchemaDocument>) => VNode): Tool =>
  toolBy(host =>
    host.shell.editor<SchemaDocument>({
      View,
      sheet: fieldSheet,
      empty: emptySchema,
      follow: followIds<SchemaDocument>(fieldsOf),
      onto: 'the designer',
      offers: [
        {
          title: 'Fields',
          entries: FIELD_TYPES.map(type => ({ id: type, label: type, color: 'teal', square: true })),
        },
      ],
      add: (doc, { entry, picked }) => fieldElement(addField(doc, entry, undefined, fieldAt(doc, picked))),
      selection: { all: doc => fieldsOf(doc).map(([element]) => element), remove: removeFields },
    }),
  );
