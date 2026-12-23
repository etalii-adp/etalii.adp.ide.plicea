/* The file of a causal loop diagram: one `<name>.cld` in YAML that holds the document; what it is, its level says. */
import { yamlForm } from '../../../../ide/ide-settings/0.0.1/disk/public';
import type { CausalLoopDocument } from '../document';

export const form = yamlForm<CausalLoopDocument>({
  identified: false,
  empty: () => ({ variables: [], links: [], loops: [] }),
});
