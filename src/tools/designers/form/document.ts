/* The document of the designer of form-based settings (etalii.adp spec 110, FR-025): sections, and in each a line per
   setting. One setting is its label, the control it gets and its value; a reference names an item and carries its id. */
export type FormField =
  | [label: string, type: 'sel' | 'text' | 'mono' | 'num' | 'area' | 'secret', value: string]
  | [label: string, type: 'ref', value: string, itemId: string]
  | [label: string, type: 'tog', value: boolean]
  | [label: string, type: 'chips', value: string[]];
export type FormSection = [title: string, fields: FormField[]];
export interface FormDocument {
  sections: FormSection[];
}
