/* What changes a form, as plain functions: the form on the page, the Toolbox, the Properties and the agent's functions
   make every change with these, so that all of them do the same. An element is named by its place: s.<section>, and
   f.<section>.<setting>. */
import type { DeepReadonly } from '../../../../../core/platform/shapes';
import type { FieldKind, FormDocument, FormField, FormSection } from './document';
import { nth } from '../../../../../core/platform/present';

export const sectionElement = (section: number): string => `s.${section}`;
export const fieldElement = (section: number, field: number): string => `f.${section}.${field}`;

/** Where an element is: its section, and its place among the settings of it where it is a setting. */
export interface FormPlace {
  section: number;
  field?: number;
}
/** The place an element names; undefined where the form has none there. */
export function placeOf(doc: DeepReadonly<FormDocument>, element: string): FormPlace | undefined {
  const [what, section, field] = element.split('.');
  const held = doc.sections[Number(section)];
  if (what === 's' && held) {
    return { section: Number(section) };
  }
  return what === 'f' && held?.[1][Number(field)] ? { section: Number(section), field: Number(field) } : undefined;
}
/** Every element of a form, in the order they are shown, each with what it is known by: its title or its label. */
export const elementsOf = (doc: DeepReadonly<FormDocument>): Array<[element: string, says: string]> =>
  doc.sections.flatMap(([title, fields], at) => [
    [sectionElement(at), `s ${title}`],
    ...fields.map(([label], field): [string, string] => [fieldElement(at, field), `f ${title} / ${label}`]),
  ]);

const listed = (text: string): string[] =>
  text
    .split(/[,\n]/)
    .map(one => one.trim())
    .filter(Boolean);
/** The value of a setting as a text. */
export function valueText(field: DeepReadonly<FormField>): string {
  if (field[1] === 'chips') {
    return field[2].join(', ');
  }
  return field[1] === 'tog' ? (field[2] ? 'Yes' : 'No') : String(field[2]);
}
/** A setting of a kind that holds what a text says, as far as the kind can hold it. */
export function fieldOf(label: string, kind: FieldKind, text = '', itemId = ''): FormField {
  switch (kind) {
    case 'tog':
      return [label, kind, /^(yes|true|on|1)$/i.test(text.trim())];
    case 'chips':
      return [label, kind, listed(text)];
    case 'ref':
      return [label, kind, text, itemId];
    default:
      return [label, kind, text];
  }
}

/** Adds a section behind another, or as the last, and answers it. */
export function addSection(doc: FormDocument, title: string, after?: number): string {
  const at = after === undefined ? doc.sections.length : after + 1;
  doc.sections.splice(at, 0, [title.trim() || 'New section', []]);
  return sectionElement(at);
}
/** Adds a setting behind the element that is chosen, or as the last one of the form, and answers it. */
export function addField(doc: FormDocument, field: FormField, picked = ''): string {
  if (!doc.sections.length) {
    addSection(doc, 'General');
  }
  const { section, field: after } = placeOf(doc, picked) ?? { section: doc.sections.length - 1 };
  const [, fields] = nth(doc.sections, section);
  const at = after === undefined ? fields.length : after + 1;
  fields.splice(at, 0, field);
  return fieldElement(section, at);
}

const sectionAt = (doc: FormDocument, element: string): FormSection | undefined => {
  const place = placeOf(doc, element);
  return place && doc.sections[place.section];
};
function replace(doc: FormDocument, element: string, by: (field: FormField) => FormField): void {
  const place = placeOf(doc, element);
  const fields = place && doc.sections[place.section]?.[1];
  if (place?.field !== undefined && fields) {
    fields[place.field] = by(nth(fields, place.field));
  }
}
/** Gives a section or a setting another name; an empty one is not taken. */
export function rename(doc: FormDocument, element: string, name: string): void {
  const called = name.trim();
  const section = sectionAt(doc, element);
  if (!called || !section) {
    return;
  }
  if (placeOf(doc, element)?.field === undefined) {
    section[0] = called;
  } else {
    replace(doc, element, field => {
      field[0] = called;
      return field;
    });
  }
}
/** Makes a setting one of another kind, with its value as far as that kind can hold it. */
export function setKind(doc: FormDocument, element: string, kind: FieldKind): void {
  replace(doc, element, field => (field[1] === kind ? field : fieldOf(field[0], kind, valueText(field))));
}
/** Gives a setting a value, said as a text: yes or no for one that is either, words between commas for a list. */
export function setValue(doc: FormDocument, element: string, text: string, itemId = ''): void {
  replace(doc, element, field => {
    const next = fieldOf(field[0], field[1], text, itemId);
    return field[1] === 'sel' && field[3] && next[1] === 'sel' ? [next[0], 'sel', next[2], field[3]] : next;
  });
}
/** Says what can be chosen of a choice; nothing takes the list away, and its value can be typed then. */
export function setChoices(doc: FormDocument, element: string, choices: readonly string[]): void {
  const told = [...new Set(choices.map(one => one.trim()).filter(Boolean))];
  replace(doc, element, field =>
    field[1] === 'sel' ? ([field[0], 'sel', field[2], ...(told.length ? [told] : [])] as FormField) : field,
  );
}
/** Moves a section among the sections, or a setting through the whole form, one place up (-1) or down (1), and answers
    where it is then. */
export function move(doc: FormDocument, element: string, by: -1 | 1): string {
  const place = placeOf(doc, element);
  if (!place) {
    return element;
  }
  const { section, field } = place;
  if (field === undefined) {
    const to = section + by;
    if (to < 0 || to >= doc.sections.length) {
      return element;
    }
    doc.sections.splice(to, 0, ...doc.sections.splice(section, 1));
    return sectionElement(to);
  }
  const [, fields] = nth(doc.sections, section);
  const to = field + by;
  if (to >= 0 && to < fields.length) {
    fields.splice(to, 0, ...fields.splice(field, 1));
    return fieldElement(section, to);
  }
  const other = doc.sections[section + by];
  if (!other) {
    return element;
  }
  const into = by < 0 ? other[1].length : 0;
  other[1].splice(into, 0, ...fields.splice(field, 1));
  return fieldElement(section + by, into);
}
/** Takes sections, with the settings in them, and settings away. */
export function removeAll(doc: FormDocument, elements: readonly string[]): void {
  const gone = new Set(elements);
  doc.sections = doc.sections.flatMap(([title, fields], section): FormSection[] =>
    gone.has(sectionElement(section))
      ? []
      : [[title, fields.filter((_, field) => !gone.has(fieldElement(section, field)))]],
  );
}
