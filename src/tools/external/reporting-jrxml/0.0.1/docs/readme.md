# JRXML Report

A designer for reports made of your data: pages with charts, tables and figures, kept in the report files that JasperReports and Jaspersoft Studio read.

![The Load forecast overview report, with its line chart selected and its data in the Properties](reporting-jrxml.png)

## What you can do

- See the report as the pages it prints, with its own data in it, and switch to Design for the parts it is made of.
- Add columns, bars, lines, areas, pies, scatter and bubble charts, radars, stock charts, plans, gauges and thermometers from the Toolbox, together with texts, tables, pictures, lines, rectangles and ellipses.
- Drag a part to move it, drag its corners to resize it, and double-click a text to type in it.
- Choose in the Properties which data a chart or a table shows, how its rows are put together, and what its axes, legend, colours and numbers look like.
- Work on the rows in the view Table, as in a spreadsheet: type in them, paste cells, or import a CSV file. Every chart follows.
- Undo and redo every change, and copy parts within a report or to another one.
- Link a part of a report with an item of another document.
- Ask the agent to make a report, to add or change a chart or a table, or to tell what a report says.
- Work on a report together with others while you share the document.

## How it is kept

One `.jrxml` file, as version 6 or version 7 of JasperReports writes it; a file stays in the version it came in, and a new one is written as version 6, which both read. Rows you type or import are kept in the report itself. A report can also read a CSV, JSON or XML file beside it, whose rows are changed in that file, and one that asks a server for its rows keeps its question; give it a few rows of an example to see it in Plicea. A change writes only what it changes: what another program put in the file stays as it is, and what Plicea cannot show is named in the Problems.

---

This tool is part of [Plicea](https://plicea.net/), where every context unfolds. The tools of ADP and the hosts they run in are listed at [akmeon.net](https://akmeon.net/tools/?hosts=plicea).
