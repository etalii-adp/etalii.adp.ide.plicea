/* Diagram of a mind map: one central topic, and under it the branches, each with its own. A node has a colour of its
   own where a person chose one (a colour of the palette by its name, or a value as #rrggbb); without one it has the
   colour of the branch it is in. A node that is folded shows none of its branches, as FreeMind keeps it. */
export interface MindNode {
  text: string;
  note?: string;
  link?: string;
  colour?: string;
  folded?: boolean;
  children?: MindNode[];
}
export interface MindMapDocument {
  root: MindNode;
}
