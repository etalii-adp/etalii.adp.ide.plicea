# Kanban board

What there is to do, who does it and how far it is, in columns and swimlanes you choose yourself.

![A board with five columns and two swimlanes, and over it the item that is opened](kanban-board.png)

## How it works

A column says how far something is, as To do, Doing and Done. A swimlane sets apart what belongs together, as the work of one team or of one release; a board without swimlanes is fine too. An item is one thing to do: a title, and a description in Markdown that shows its first three lines on the card and all of it when you open the item.

Keep few items in Doing. A column can have a limit: its number turns red once more is in it, which says that something has to be finished before something else begins.

## What you can do

- Drag an Item, a Column or a Swimlane from the Toolbox to where you want it. The place lights up, and a line shows between which two it comes. A double-click in the Toolbox adds one too, as does one in an empty part of a column.
- Drag an item to another column, to another swimlane, or up and down. Drag the head of a column or the name of a swimlane to change their order. Hold Shift to select several items and drag them together.
- Open an item with a double-click or Enter. A popup shows all of it: read its description, tick its steps, and press on it to write. Drag its corner to make it larger, and close it with Escape or a click beside it.
- Change the title, the description, the person and the tags of the item that is selected in the Properties too. An item can have a color, and lead to another item of the project.
- Search beside the breadcrumbs. Click in the field to see every tag and everybody with an item, with how many they have, and pick one. Type a word for what is in the titles and the descriptions, `#tag` for a tag and `@name` for a person, or several of them. A click on a tag or a person on a card does the same.
- Name a column or a swimlane with a double-click, and give it a color or a limit in the Properties. What is in a column you delete goes to the column beside it, and what is in a swimlane you delete stays on the board.
- Go from card to card with the arrows, and move a card with Alt, Shift and an arrow.
- Link an item, a column or a swimlane with an item of another document.
- Let the agent do all of this too, and work on it together with others through Collaborate.

## How it is kept

One `.adp` file in YAML.

---

This tool is part of [Plicea](https://plicea.net/), where every context unfolds. The tools of ADP and the hosts they run in are listed at [akmeon.net](https://akmeon.net/tools/?hosts=plicea).
