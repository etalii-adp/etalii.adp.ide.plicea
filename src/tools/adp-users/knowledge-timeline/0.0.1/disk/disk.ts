/* The file of a timeline: one `<name>.tml` in YAML that holds the document; what it is, its level says. */
import { yamlForm } from '../../../../ide/ide-settings/0.0.1/disk/public';
import type { TimelineDocument } from '../document';

export const form = yamlForm<TimelineDocument>({
  identified: false,
  empty: () => ({ timeline: 1, elements: [], connections: [] }),
});
