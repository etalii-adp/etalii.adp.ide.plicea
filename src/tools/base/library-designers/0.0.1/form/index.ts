/* The designer of form-based settings (data sources, models, agents, environments, themes, components), a building
   block a tool shows its items in (etalii.adp spec 110, FR-024): it reaches the page through the tool contract alone.
   Sections and settings are added from the Toolbox or the form, filled in on the form, and named, moved, made another
   kind and taken away in the Properties. */
import { followIds, toolBy, type Tool, type ToolboxGroup } from '../../../../../core/client/portal/tool/kit';
import { emptyForm, FIELD_KINDS, type FieldKind, type FormDocument } from './document';
import { addField, addSection, elementsOf, fieldOf, placeOf, removeAll } from './edits';
import { Form } from './form.tsx';
import { formSheet } from './sheet';

const SECTION = 'section';
const OFFERS: readonly ToolboxGroup[] = [
  { title: 'Form', entries: [{ id: SECTION, label: 'Section', icon: 'form', color: 'blue' }] },
  {
    title: 'Settings',
    entries: FIELD_KINDS.map(([id, label, icon]) => ({ id, label, icon, color: 'teal' })),
  },
];

/* the designer of form-based settings, as a tool's view */
export const form = (): Tool =>
  toolBy(host =>
    host.shell.editor<FormDocument>({
      View: Form,
      sheet: formSheet,
      empty: emptyForm,
      follow: followIds<FormDocument>(elementsOf),
      onto: 'the form',
      offers: OFFERS,
      add: (doc, { entry, picked }) => {
        if (entry === SECTION) {
          return addSection(doc, 'New section', placeOf(doc, picked)?.section);
        }
        const [, label = ''] = FIELD_KINDS.find(([kind]) => kind === entry) ?? [];
        return addField(doc, fieldOf(label, entry as FieldKind), picked);
      },
      selection: {
        all: doc => elementsOf(doc).flatMap(([element]) => (element.startsWith('f') ? [element] : [])),
        remove: removeAll,
      },
    }),
  );
export type { FormDocument, FormField, FormSection } from './document';
