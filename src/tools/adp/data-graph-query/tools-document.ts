/* Editor of a graph query: its text, and whether what it finds shows as a table or as a graph */
export interface GraphQueryDocument {
  text: string;
  shows?: 'table' | 'graph';
}
