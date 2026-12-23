/* The file of a Sankey diagram: one `<name>.adp` in YAML that says what the document is and holds it. */
import { yamlForm } from '../../../../ide/ide-settings/0.0.1/disk/public';
import type { SankeyDocument } from '../document';

export const form = yamlForm<SankeyDocument>({
  identified: true,
  empty: () => ({ sankey: 1, nodes: [], flows: [] }),
});
