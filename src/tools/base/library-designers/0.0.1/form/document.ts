/* The document of the designer of form-based settings (etalii.adp spec 110, FR-025): sections, and in each a line per
   setting. One setting is its label, the control it gets and its value; a reference names an item and carries its id,
   and a choice may carry what can be chosen. */
export type FormField =
  | [label: string, type: 'sel', value: string, choices?: string[]]
  | [label: string, type: 'text' | 'mono' | 'num' | 'area' | 'secret', value: string]
  | [label: string, type: 'ref', value: string, itemId: string]
  | [label: string, type: 'tog', value: boolean]
  | [label: string, type: 'chips', value: string[]];
export type FieldKind = FormField[1];
export type FormSection = [title: string, fields: FormField[]];
export interface FormDocument {
  sections: FormSection[];
}

/** What each kind of setting is called where a person or the agent chooses one. */
export const FIELD_KINDS: ReadonlyArray<readonly [kind: FieldKind, label: string, icon: string]> = [
  ['text', 'Text', 'pencil'],
  ['area', 'Long text', 'note'],
  ['mono', 'Code or address', 'code'],
  ['num', 'Number', 'sigma'],
  ['sel', 'Choice', 'dropdown'],
  ['tog', 'Yes or no', 'check'],
  ['chips', 'List of words', 'tagi'],
  ['ref', 'Item of the project', 'link'],
  ['secret', 'Where a secret is kept', 'lock'],
];
export const emptyForm = (): FormDocument => ({ sections: [] });
