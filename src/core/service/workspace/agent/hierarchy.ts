/* The hierarchy of a project and the canvas of its levels, as the agent a person set reads and changes them (an
   experiment beyond etalii.adp spec 115): what is where, what an item holds, and the functions that add and rename
   items and draw on the canvas of a level, the project's own, an area's or a group's: its notes, the arrows between
   its items and where its items stand. Every change is the call a person's page makes (Server.run), so it is the same
   command, kept for Undo and shown in every window, and collaboration sees it as it sees the person's own. */

/** What the agent is told of the hierarchy, beside what Plicea tells it. */
export const HIERARCHY_ABOUT =
  'A project is one hierarchy: areas and groups hold diagrams, designers, documents and files, and the project, each area and each group has a canvas, where its items stand as cards, with arrows between them and notes beside them. list_items shows the hierarchy and its ids; read_canvas reads a canvas; add_item adds a new item, which its own functions then fill; move_item moves an item to another level or to another place in its own, which is the order the Explorer shows; the canvas_ functions draw notes and arrows and move cards.';
