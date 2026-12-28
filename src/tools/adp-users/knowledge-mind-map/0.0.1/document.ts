/* Diagram of a mind map: one central topic, and under it the branches, each with its own. A node has a colour of its
   own where a person chose one (a colour of the palette by its name, or a value as #rrggbb); without one it has the
   colour of the branch it is in. A node that is folded shows none of its branches, as FreeMind keeps it. A node has an
   id once its mind map was shared with others, by which the changes of several people are told apart (spec 102).

   What a node says shows in one of three text modes: compact, on one line cut short where it is long; expanded, on one
   line as long as it is; and multiline, wrapped to the width of a compact node and as many lines high as that takes,
   with the line breaks it was typed with. A node without a mode of its own shows in the mode of its map, and a map
   without one in compact.

   Beside its nodes a mind map has notes, as a canvas has: each a text in Markdown, in a colour of its own, where it is
   and how large, with who added it and when. Where a note is is counted from the middle of the central topic, so that
   it stays beside the nodes it was put beside as the map grows around it. */
export type TextMode = 'compact' | 'expanded' | 'multiline';
export interface MindNode {
  id?: string;
  text: string;
  note?: string | undefined;
  link?: string | undefined;
  colour?: string | undefined;
  folded?: boolean;
  mode?: TextMode;
  children?: MindNode[];
}
export interface MindNote {
  id: string;
  text: string;
  colour: string;
  x: number;
  y: number;
  width: number;
  height: number;
  author?: string;
  /* when it was added, as an ISO 8601 date and time */
  addedAt?: string;
}
export interface MindMapDocument {
  root: MindNode;
  mode?: TextMode;
  notes?: MindNote[];
}
