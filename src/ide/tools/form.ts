/* Designer: form-based settings (data sources, models, agents, environments, themes, components). */
import { h } from 'preact';
import { draw } from '../../common/dom';
import { byId, readOnlyBy } from '../model';
import { openDoc } from '../open';
import { project } from '../storage';
import type { DeepReadonly, FormDocument } from '../types';
import { Form } from './form.tsx';
import { waiting, type Tool } from './shared';

export const formTool: Tool = (area, item) => {
  const doc = project.content.doc<FormDocument>(item);
  if (doc === undefined) {
    waiting(area, item);
    return;
  }
  /* an item nothing was written of yet has its name to set, and no more */
  const sections: DeepReadonly<FormDocument['sections']> = doc?.sections ?? [
    ['General', [['Name', 'text', item.name]]],
  ];
  draw(area, h(Form, { key: item.id, item, sections, locked: !!readOnlyBy(item), itemOf: byId, open: openDoc }));
};
