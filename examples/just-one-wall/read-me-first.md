# Just one wall

A small clinic needs a larger waiting room, so one wall moves 1.20 metres. It is just one wall. What could go wrong? This project finds out before anybody picks up a hammer. It is the project of the video "Change one wall, what else changes?".

## How it is composed

Everything is in the area One wall, and each item opens in the tool that fits it.

- **The promises**: eight requirements of the clinic, in three parts, each with the number it is held against.
- **Clinic**: the building as a parametric model in an IFC file, with its plan and its 3D view. The wall behind the waiting room is orange. Its parameter `WaitingDepth` is the depth of the waiting room: the walls of the corridor and the beam follow it.
- **What hangs on the wall**: a cascading dependency graph. Press the circle of the wall to break it, and see which promises go with it.
- **Does it still hold**: the eight promises held against the building as it was, with the wall 1.20 metres further, and as it is now, with the wall 0.60 metres further.

## Try it yourself

Select the orange wall and set its Y to 5.7, and set the parameter `WaitingDepth` to 5.7 as well. The Problems panel then says which door has a wall in it. The window, the couch and the circle a wheelchair turns in are yours to find.

## What it is not

It is an example of how a change is looked into, not advice on a building. The clinic, its brief and the rules for the depth of the beam are invented, and a beam is never chosen by such a rule alone: a structural engineer calculates it. The table is written by hand from the model and does not follow it. The rules that apply to a real clinic depend on where it stands.

## Where the figures come from

The pages were opened on 27 December 2026.

- [2010 ADA Standards, 304](https://www.corada.com/documents/2010ADAStandards/304), a circle of 60 inches (1.525 m) for a wheelchair to turn in
- [2010 ADA Standards, 404](https://www.corada.com/documents/2010ADAStandards/404-2), a door with at least 32 inches (0.815 m) clear
- [NHS Property Services, standard health design standards](https://www.property.nhs.uk/media/mu5luyza/nhsps-standard-health-design-standards-appendix-i.pdf), 16 m² for a consulting or examination room
