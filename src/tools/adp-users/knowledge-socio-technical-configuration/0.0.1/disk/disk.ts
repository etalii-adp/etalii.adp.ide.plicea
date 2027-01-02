/* The file of a socio-technical configuration: one `<name>.adp` in YAML that says what the document is and holds it. */
import { yamlForm } from '../../../../ide/ide-settings/0.0.1/disk/public';
import type { ConfigDocument } from '../document';

export const form = yamlForm<ConfigDocument>({
  identified: true,
  empty: () => ({ rings: [], segments: [], topics: [], elements: [], alike: [] }),
});
