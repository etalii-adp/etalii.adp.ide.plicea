/* What form.tsx draws, worked out without markup: what each control of a setting does. */
import type { DeepReadonly, Item, Shown } from '../../../../../core/client/portal/tool/kit';
import { slug } from '../../../../../core/client/portal/tool/kit';
import { emptyForm, type FormDocument, type FormField } from './document';
import { addField, addSection, fieldElement, fieldOf, setValue, valueText } from './edits';
import { choosesItem, itemChoices } from './sheet';

/* a color as the control of the browser takes it */
const COLOR = /^#[0-9a-f]{6}$/i;

/* a setting as it is drawn: what it is called on the page, and what its control does */
export interface DrawnField {
  field: DeepReadonly<FormField>;
  element: string;
  id: string;
  text: string;
  locked: boolean;
  on: boolean;
  /* the color a setting of a code holds, where it is one */
  color: string | undefined;
  /* the item a reference names, and the items it can name */
  item: Item | undefined;
  items: () => ReadonlyArray<readonly [id: string, name: string]>;
  set: (value: string) => void;
  choose: (itemId: string) => void;
  pick: () => void;
  /* takes a word of a list away, or adds what was typed */
  without: (at: number) => void;
  withWord: (word: string) => void;
}
export interface DrawnSection {
  title: string;
  element: string;
  on: boolean;
  pick: () => void;
  fields: DrawnField[];
  add: () => void;
}

/* what Form shows and what its events do, worked out before it is drawn */
export function useForm({ host, item, doc, picked, pick, change, locked, open }: Shown<FormDocument>): {
  sections: DrawnSection[];
  locked: boolean;
  addSection: () => void;
  open: (item: Item) => void;
  icon: Shown<FormDocument>['host']['symbols']['itemIcon'];
} {
  const held = doc ?? emptyForm();
  const chosen = new Set(picked.split(' '));
  let at = 0;
  const drawn = (field: DeepReadonly<FormField>, section: number, place: number): DrawnField => {
    const element = fieldElement(section, place);
    const text = valueText(field);
    const put = (value: string, itemId?: string): void =>
      void change(now => {
        setValue(now, element, value, itemId);
      }, element);
    const words = field[1] === 'chips' ? field[2] : [];
    return {
      field,
      element,
      /* the settings are counted through the sections, so that no two controls are called the same */
      id: `f${at++}-${slug(field[0])}`,
      text,
      locked,
      on: chosen.has(element),
      color: field[1] === 'mono' && COLOR.test(text) ? text : undefined,
      item: field[1] === 'ref' ? host.hierarchy.byId(field[3]) : undefined,
      items: () => itemChoices(host, item.id),
      set: value => {
        if (value !== text) {
          put(value);
        }
      },
      choose: id => {
        put(...choosesItem(host, id));
      },
      pick: () => {
        if (!chosen.has(element)) {
          pick(element);
        }
      },
      without: word => {
        put(words.filter((_, one) => one !== word).join(','));
      },
      withWord: word => {
        if (word.trim()) {
          put([...words, word].join(','));
        }
      },
    };
  };
  return {
    sections: held.sections.map(([title, fields], section) => ({
      title,
      element: `s.${section}`,
      on: chosen.has(`s.${section}`),
      pick: () => {
        pick(`s.${section}`);
      },
      fields: fields.map((field, place) => drawn(field, section, place)),
      add: () => {
        let made = '';
        void change(
          now => {
            const last = now.sections[section]?.[1].length ?? 0;
            made = addField(
              now,
              fieldOf('New setting', 'text'),
              last ? fieldElement(section, last - 1) : `s.${section}`,
            );
          },
          () => made,
        );
      },
    })),
    locked,
    addSection: () => {
      let made = '';
      void change(
        now => {
          made = addSection(now, 'New section');
        },
        () => made,
      );
    },
    open,
    icon: host.symbols.itemIcon,
  };
}
