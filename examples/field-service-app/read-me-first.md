# Field service app

Every morning the field technicians of Atlas Energy start their van and open one app: it holds the day the planners made for them, each visit with its address, its steps and the parts it needs. On site the technician ticks off the steps, photographs the meter before and after, and closes the visit. Much of the grid is in cellars and in fields without a signal, so everything works offline, and the work done waits in a queue until the van is back in reach of the network.

This project is that app, from the first idea to the release in the stores.

## How it is composed

Each area in the Explorer is one part of the work, and each item opens in the tool that fits it.

- **Knowledge**: the tables everything else builds on: the technicians and their crews, the kinds of visit and the steps each takes, and the risks of working in the field.
- **Explore**: a mind map of what the app could do, a causal loop diagram of why a visit has to be made twice, a sketch of a technician's day, a radar of the mobile technologies and a Wardley map of the chain from the planner to the meter.
- **Plan**: the requirements, a timeline of the releases, a graph of what each release depends on, the log of every decision, and the prompts that are next for the coding agent.
- **Technician app**: the app itself: its screens and its theme.
- **Out in the field**: where the work happens: the depots, today's visits and the service districts as map data, the maps drawn from them, and the standby of the crews when a storm comes.
- **Quality**: what fails when one part fails, the end-to-end tests that run offline, and the acceptance in the field.
- **Components**: the design system and the sign-in, linked from the repositories they live in and shared with the Atlas Platform.

**Feature specs** holds the features of the app as GitHub Spec Kit writes them: what each one is for, its plan and its tasks.

## How the tools lead to each other

The same thing shows in more than one tool: offline planning is a branch of the mind map, a bar on the timeline and a box in the graph of what the releases depend on. These are one item, linked across the documents. Pick Link on any of them to see the others, and a rename in one reaches them all.

An element that builds on something elsewhere in the project carries a small button with the icon of that item. Click it to go there: from a risk to the loop it feeds, from a decision to the requirement it settled, from a visit on the map to the screen the technician sees.
