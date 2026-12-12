/* Designer of a knowledge base: a table of entries, each with a value for every property */
export type KnowledgeProperty = 'title' | 'text' | 'select' | 'date' | 'person' | 'number';
export interface KnowledgeEntry {
  cells: string[];
  link?: string;
}
export interface KnowledgeDocument {
  properties: { name: string; type: KnowledgeProperty }[];
  entries: KnowledgeEntry[];
}
