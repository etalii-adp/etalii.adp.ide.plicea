/* The file of an organization structure: one `<name>.adp` in YAML that says what the document is and holds it. */
import { yamlForm } from '../../../../ide/ide-settings/0.0.1/disk/public';
import type { OrgDocument } from '../document';

export const form = yamlForm<OrgDocument>({
  identified: true,
  empty: () => ({ units: [], lines: [] }),
});
