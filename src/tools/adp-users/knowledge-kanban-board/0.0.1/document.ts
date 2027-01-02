/* The document of a Kanban board: its columns, which say how far something is, its swimlanes, which set apart what it is
   of, and its items in their order. An item is in one column, and in one swimlane where the board has them. */

/** The color something is drawn in, one of Plicea's. */
export type KanbanColor = 'blue' | 'green' | 'red' | 'yellow' | 'purple' | 'orange' | 'teal' | 'muted';

export interface KanbanColumn {
  id: string;
  name: string;
  color?: KanbanColor;
  /* how many items it holds at most */
  limit?: number;
}
export interface KanbanLane {
  id: string;
  name: string;
  color?: KanbanColor;
}
export interface KanbanItem {
  id: string;
  title: string;
  /* the ids of the column and the swimlane it is in; one without a swimlane stands beside them all */
  column: string;
  lane?: string;
  /* what it is about, in Markdown */
  text?: string;
  /* who does it */
  assignee?: string;
  tags?: string[];
  color?: KanbanColor;
  /* the item of the project it leads to */
  link?: string;
}
export interface KanbanDocument {
  columns: KanbanColumn[];
  lanes: KanbanLane[];
  items: KanbanItem[];
}
