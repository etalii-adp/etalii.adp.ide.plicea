# Hierarchical Requirement Designer

A designer for the requirements of one subject: the parts of the subject as items, and the requirements in them, on one page that reads from left to right. It is the Hierarchical Requirement Designer of ADP, as the standalone IDE has it, with the same page and the same files.

![The requirements of a web shop: its items as boxes at the left, each with its requirements and further items to its right](hierarchical-requirement-designer.png)

## What you can do

- Add items and requirements with the controls at the end of every item, or with Ctrl+Enter on a selected one, and type their titles and descriptions in place.
- Drag an item or a requirement by its grip to another place, with everything in it, and delete one with the Delete key.
- Give an entry tags, and a requirement a category and a state, each from a list you can rename, recolour and reorder.
- Refer to another entry from a description with `#`, and select the reference to go to it.
- Keep questions, remarks, warnings and ideas about an entry as its assessments, and resolve them.
- Narrow the page with a query such as `#legal category:functional` and sort the entries, each from its button at the right of the breadcrumbs, and store a query under a name. The status bar says how many requirements show.
- See where the selected entry is in the row of the breadcrumbs, after the document's own, and select a step there to go to that item.
- Collapse an item, make an item the left edge of the page, and drag the edge of a column of items to set its width.
- Link an entry with items of other documents, work on a document with others at the same time, and let the agent read and change it, its lists and its stored filters among them.

## How it is kept

One Markdown file, `<name>.requirements.md`, that people and agents write together: its first line says what it is, and its entries are bullets with numbers that are never changed or used again (`ITEM-0001`, `REQ-0001`). The colours and order of the lists, what is collapsed, the stored filters and the widths of the columns are in a registration beside it, `<name>.requirements.adp`. Both are the files of the standalone IDE's designer, so a document opens in either.

---

This tool is part of [Plicea](https://plicea.net/), where every context unfolds. The tools of ADP and the hosts they run in are listed at [akmeon.net](https://akmeon.net/tools/?hosts=plicea).
