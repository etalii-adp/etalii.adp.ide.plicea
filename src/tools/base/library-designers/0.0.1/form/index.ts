/* The designer of form-based settings (data sources, models, agents, environments, themes, components), a building
   block a tool shows its items in (etalii.adp spec 110, FR-024): it reaches the page through the tool contract alone. */
import { h } from 'preact';
import { draw, type DeepReadonly, type Tool } from '../../../../../core/client/portal/tool/kit';
import type { FormDocument } from './document';
import { Form } from './form.tsx';

/* the designer of form-based settings, as a tool's view */
export const form = (): Tool => (area, item, host) => {
  const doc = host.hierarchy.doc<FormDocument>(item);
  if (doc === undefined) {
    host.shell.waiting(area, item);
    return;
  }
  /* an item nothing was written of yet has its name to set, and no more */
  const sections: DeepReadonly<FormDocument['sections']> = doc?.sections ?? [
    ['General', [['Name', 'text', item.name]]],
  ];
  draw(
    area,
    h(Form, {
      key: item.id,
      sections,
      locked: !!host.hierarchy.lockedWhy(item) || !!host.hierarchy.unwritable(item),
      itemOf: host.hierarchy.byId,
      icon: host.symbols.itemIcon,
      open: item => {
        host.shell.openDoc(item);
      },
    }),
  );
};
export type { FormDocument, FormField, FormSection } from './document';
