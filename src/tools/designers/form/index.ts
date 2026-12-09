/* The designer of form-based settings (data sources, models, agents, environments, themes, components), a building
   block a tool shows its items in (etalii.adp spec 110, FR-024): it reaches the page through the tool contract alone. */
import { h } from 'preact';
import { host } from '../../../client/common/tool/host';
import { draw, type DeepReadonly, type Tool } from '../../../client/common/tool/kit';
import type { FormDocument } from './document';
import { Form } from './form.tsx';

/* the designer of form-based settings, as a tool's view */
export const form = (): Tool => (area, item) => {
  const doc = host.stores.doc<FormDocument>(item);
  if (doc === undefined) {
    host.documents.waiting(area, item);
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
      locked: !!host.items.lockedWhy(item) || !!host.items.unwritable(item),
      itemOf: host.items.byId,
      icon: host.catalogue.itemIcon,
      open: item => host.open.openDoc(item),
    }),
  );
};
export type * from './document';
