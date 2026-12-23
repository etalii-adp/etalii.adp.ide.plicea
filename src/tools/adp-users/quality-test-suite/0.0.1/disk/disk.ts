/* The file of a test suite: the `suite.yaml` of its folder, in YAML; what the suite is, the folder's own .adp says. */
import { yamlForm } from '../../../../ide/ide-settings/0.0.1/disk/public';
import type { CheckDocument } from '../../../../base/library-designers/0.0.1/disk/public';

export const form = yamlForm<CheckDocument>({
  identified: false,
  empty: () => ({ rows: [], lastRun: '' }),
});
