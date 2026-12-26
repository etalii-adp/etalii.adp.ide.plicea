/* The file of a network client, for the disk/ of each: one `<name>.adp` in YAML that says what the document is and holds
   it, a request to a line. */
import type { DiskForm, TextForm } from '../../../../../core/platform/disk';
import { yamlForm } from '../../../../ide/ide-settings/0.0.1/disk/public';
import type { NetDocument } from '../document';

export type { NetDocument } from '../document';
export const clientForm = (): DiskForm<NetDocument> & { text: TextForm<NetDocument> } =>
  yamlForm<NetDocument>({ identified: true, empty: () => ({ client: 1, requests: [] }) });
