/* The file of a platform service: one `<name>.service.yaml` in YAML that holds the document; what it is, its level
   says. */
import { yamlForm } from '../../../../ide/ide-settings/0.0.1/disk/public';
import type { FormDocument } from '../../../../base/library-designers/0.0.1/disk/public';

export const form = yamlForm<FormDocument>({
  identified: false,
  empty: () => ({ sections: [] }),
});
