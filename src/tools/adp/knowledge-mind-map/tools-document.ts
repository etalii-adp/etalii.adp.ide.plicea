/* Diagram of a mind map: one central topic, and under it the branches, each with its own */
export interface MindNode {
  text: string;
  note?: string;
  link?: string;
  children?: MindNode[];
}
export interface MindMapDocument {
  root: MindNode;
}
