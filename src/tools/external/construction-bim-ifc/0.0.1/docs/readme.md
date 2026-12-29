# BIM model

A building information model that follows its parameters, kept in one IFC file: as `.ifc`, the text form most programs write, or as `.ifcxml`. A storey is drawn on a plan, the whole building is seen in 3D beside it, and a measure is a number or a formula: change `FloorHeight` once, and the walls, windows and stairs that follow it change with it.

![An operations building: its storeys and elements at the left, the plan of the ground floor in the middle and the building in 3D beside it](construction-bim-ifc.png)

## Start

1. Add a BIM model to a folder, or open an `.ifc` or `.ifcxml` file of your project.
2. Choose Wall in the Toolbox, click where it starts and at each corner, and press Esc to end. Walls that meet at a corner are joined.
3. Choose Door or Window and click on a wall. It stays in its wall when the wall moves.
4. Draw the floor, the rooms and the roof by their corners, and place columns, beams, stairs and furniture.

## What you can do

- See every storey as a floor plan and the building in 3D, side by side or one of them alone.
- Move elements on the plan, drag the ends of a wall or the corners of a slab, and move or turn elements in 3D with handles.
- Read and change the measures of an element in the Properties: a number, or a formula that starts with `=`, as `=WallHeight - 0.4`.
- Keep parameters of the project, each a number or a formula over others. Whatever names one follows it at once, how high a storey lies included.
- Give elements a type, as "Outer wall": its measures are those of all its elements, until an element says its own.
- Say what things are made of, with materials and their colours, and give an element any property, in property sets as `Pset_WallCommon`.
- Copy or move elements to another storey, duplicate them and remove them, with Undo and Redo for every step.
- Save a model in the other form beside it: Save as ifcXML, or Save as IFC.
- Open the file as text at any time. What you did not change is written back as it was, whichever program wrote it.
- Ask the agent to read the model and to build or change it, and work on it with others at the same time.

Whatever is wrong in the file is listed in the Problems on its line: an entity the schema does not have, a reference that leads nowhere, a formula that cannot be worked out, a door that does not fit in its wall.

## In a formula

A formula has numbers, the names of parameters, `+ - * / ^` and brackets, and the functions `min`, `max`, `abs`, `round`, `floor`, `ceil`, `sqrt`, `sin`, `cos` and `tan`. `StoreyHeight` is how high the storey of the element is. Lengths are metres, whatever unit the file counts in, and angles are degrees.

Parameters and formulas are kept in property sets of the file, `Plicea_Parameters` of the project and `Plicea_Formulas` of an element, a type or a storey. Another program shows them as properties and sees the measures as they were last worked out.

## Which files

It reads IFC2x3, IFC4 and IFC4x3, and writes a file back in the version it has. A new model is IFC4.

## What it does not do yet

- Curved walls and surfaces made of splines (NURBS) are not edited, and splines are not drawn; the page says which shapes it leaves out.
- The measures of an element from another program can be changed where its shape is a plain extrusion, as most walls, slabs and columns are. Any other element is shown, and can be moved, named, given properties and removed.
- Pipes, ducts and cables, drawings to print and the detection of clashes are not there.
- A packed file, `.ifczip`, is not opened.

---

This tool is part of [Plicea](https://plicea.net/), where every context unfolds. The tools of ADP and the hosts they run in are listed at [akmeon.net](https://akmeon.net/tools/?hosts=plicea).
