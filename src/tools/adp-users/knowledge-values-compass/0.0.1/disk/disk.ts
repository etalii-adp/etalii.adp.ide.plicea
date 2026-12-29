/* The file of a values compass: one `<name>.adp` in YAML that says what the document is and holds it. */
import { yamlForm } from '../../../../ide/ide-settings/0.0.1/disk/public';
import type { CompassDocument } from '../document';
import { REFLECT } from './values';

export const form = yamlForm<CompassDocument>({
  identified: true,
  empty: () => ({ scale: 'choice', reflect: REFLECT.usual, values: [], comparisons: [] }),
});
