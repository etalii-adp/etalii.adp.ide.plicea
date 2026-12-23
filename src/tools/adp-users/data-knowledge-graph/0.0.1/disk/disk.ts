/* The file of a knowledge graph: the `graph.adp` of its folder, in YAML; what the graph is, the folder's own .adp says. */
import { yamlForm } from '../../../../ide/ide-settings/0.0.1/disk/public';
import type { KnowledgeGraphDocument } from '../document';

export const form = yamlForm<KnowledgeGraphDocument>({
  identified: false,
  empty: () => ({ types: [], relations: [], nodes: [], edges: [] }),
});
