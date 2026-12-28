# One substation

In the night of 20 March 2025 one substation in west London, North Hyde, went dark, and Heathrow closed for most of a day. The airport had three power supplies, and the other two kept working. This project looks for the reason. It is the project of the video "One substation failed. Heathrow closed. It had two more."

## How it is composed

Everything is in the area North Hyde, and each item opens in the tool that fits it.

- **Where it happened**: a map of the substation, the terminals of Heathrow, the data centres around it, the five stations that lost their power and Hillingdon Hospital. **Substation**, **Terminals**, **Data centres**, **Stations** and **Hospital** are the data it is drawn from.
- **Who lost the power**: a table of who was hit, what kept each of them running, and for how long the power was gone, with the paragraph of the report behind every row.
- **Who knew what**: a table of what was known before that night, and by whom.
- **What Heathrow needs**: a cascading dependency graph. Press the circle of an element to make it fail, and see what fails with it. It is left as it is at the end of the video, with transformer 3 and the shared line broken, and with supplies that take over by themselves. Set the knockout threshold of "Heathrow open" to 75 to see the night as it was: each supply feeds its own part of the airport, so it needs all three.

## What it is not

It is a way of looking at what depends on what, not an investigation, and it blames nobody. The dependency graph is a simplification: it leaves most of the real network out, and supplies that take over by themselves are a what-if. The report says that this may have helped, not that it would have kept the airport open. The map shows the data centres that volunteers have mapped; it does not say which of them lost the power. The people who made the project in the video are invented.

## Where the facts come from

The pages were opened on 27 December 2026.

- [National Energy System Operator, North Hyde Substation Outage, final report](https://www.neso.energy/document/363891/download), 30 June 2025. The numbers in the column "Paragraph" are its paragraphs
- The map data: © OpenStreetMap contributors, available under the [Open Database License](https://www.openstreetmap.org/copyright), asked through Overpass on 27 December 2026
