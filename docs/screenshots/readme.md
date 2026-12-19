# Screenshots

Part of the [README](../../README.md) of Plicea.

The images of Plicea's tools that the tool catalogue at [akmeon.net](https://akmeon.net/tools/?hosts=plicea) shows, and how each was taken, precisely enough that anyone retakes a comparable image after a change of the user interface. When a tool changes so that its image no longer shows what a user sees, retake it.

## How they are taken

- **Source material**: only the example projects of [`examples/`](../../examples/) appear, as the online version of Plicea opens them: the Atlas Platform (with the components it links to), the Smart Charging Strategy and the Field Service App.
- **App**: the online version of Plicea, built from this repository (`npm ci`, `npm run generate`, `npm run build`) and served from `dist/pages`, with the storage in the page (`?backend=browser`).
- **Browser**: headless Chromium through Playwright, viewport **1600×1000 CSS px, device pixel ratio 1**, the viewport alone, no browser chrome.
- **Theme**: dark. Plicea follows the browser's `prefers-color-scheme`, so the script asks for the dark one.
- **Layout**: the documents the example opens with are closed and so is the Git panel. For each image the Explorer is folded up to the project and opened down to the document, which is the only document open. A project, area or application shows its canvas; a diagram wider than the room is fitted into it.
- **Maps**: a map shows its layers on the base map its Settings say, OpenStreetMap by default; the script waits until every tile of the base is drawn, so the machine that takes them must reach the tile servers. A map's base makes its PNG well over the budget, so `python docs/screenshots/shrink.py <image.png>` draws it in fewer colours (Pillow) until it fits.
- **Format and budget**: PNG; each image ≤ 300 KB.

The one exception is `claude-project-viewer.png`: the online version reads no Claude project, so it is taken on the program, over the fixtures of the tool (a Claude Code folder made up for its tests), with the same viewport and theme: `SCREENSHOT=docs/screenshots/claude-project-viewer.png node test/e2e/claude-project.mjs image` after the build.

Each image is copied as well into the `docs/` folder of every tool it shows (`src/tools/<set>/<tool>/docs/`), whose `readme.md` shows it beside the tool's npm package ([docs/tools.md](../tools.md)); `node docs/screenshots/capture.mjs --copy` copies them again without taking any, and `test/unit/tool-npm.test.ts` refuses a copy that differs. The images of the tools the catalogue has no image of (the system tools of the IDE, the administration portal, whose page the online version opens at `admin/index.html?backend=browser`, and the kinds the examples hold none of, which the script makes in the Field Service App after accepting them) are taken by the same script into those `docs/` folders alone, in the same way; a window of the IDE (the Explorer, the Toolbox, the Properties, the Git window) is taken alone, at its size.

[`capture.mjs`](capture.mjs) does all of the above: `node docs/screenshots/capture.mjs` after the build takes every image, and `node docs/screenshots/capture.mjs scribbles.png` takes one. It exits with a code other than 0, naming the image, when a document did not open. Check what each image shows against the table below before committing a retake.

## The images

| Image | Document opened | What must be visible |
|---|---|---|
| `prompt-queue.png` | Atlas Platform → AI → Prompts → Next for the agent | The prompt queue as a list: five prompts with their state icons (one processed, one being processed, three prepared), their type and their text, the Markdown of a prompt drawn as it reads, and the tabs that count the prompts by state. Nothing selected. |
| `claude-project-viewer.png` | Atlas Platform → AI → Prompts → Claude sessions, on the program, over a made-up Claude Code folder | The threads of a Claude Code project, newest first, with the state filter and the search above them; the conversation of the chosen one, its first tool call unfolded and its link drawn; the prompt with the model and the line about the plan usage; the project in the Properties. |
| `cascading-dependency-graph.png` | Atlas Platform → Quality → Outage impact | The services of the platform and the dependencies between them, the Telemetry stream failed in red and marked critical, and what it takes down after it: red where too few inputs keep working, yellow where the service is impaired, green where it holds. |
| `scribbles.png` | Atlas Platform → Documentation → Platform sketch | A hand-drawn sketch of the platform from the smart meters to the portal: shapes, pen and marker strokes, a speech bubble, solid and dashed lines; the Toolbox with its drawing tools, lines and shapes. |
| `html-editor.png` | Atlas Platform → Documentation → Release notes | The release notes as a page that is edited in place: the formatting bar above it, headings, a list and a table, the Desktop, Tablet and Phone widths, and the page's sections in the Properties. |
| `spec-kit.png` | Atlas Platform → Feature specs | The Overview of the project's Spec Kit features: the counts of features, those in progress and done, the share of tasks done, and a card per feature with its number, state and steps. |
| `nato-vector-graphics.png` | Atlas Platform → Data analysis → Map data → Outage response | The overlay of an outage response on the base map of Utrecht: the military symbols of the repair crews, the command post, the workshop and the first aid post, drawn with their labels, the dashed area of the response and the line between the sectors; the Toolbox with its drawing tools and symbols, and the NVG version in the Properties. |
| `technology-radar.png` | Smart Charging Strategy → Explore → Global technology radar | The technologies on the curve of the hype, from the innovation trigger to the plateau of productivity, each dot coloured by how long until its plateau, as the legend above the curve says. Nothing selected. |
| `ai-agent.png` | Atlas Platform → AI → Agents → Outage triage agent | The agent as a form: its model, its instructions, the tools it may use, and its guardrails: what needs approval, its evaluation set and the hand-over to a person. |
| `ai-evaluation-set.png` | Atlas Platform → AI → Evaluation sets → Triage golden set | The scenarios of the set as a table, each with its result (passed or failed), its owner and its duration, and Run All above them. |
| `ai-model.png` | Atlas Platform → AI → Models → Load forecast | The model as a form: its base model, target, features and training data, the evaluation set and the error it must stay below, how often it is retrained, and where it is served. |
| `ai-prompt.png` | Atlas Platform → AI → Prompts → Summarize outage | The prompt as text, with its numbered lines. |
| `map-view.png` | Atlas Platform → Data analysis → Maps → Open outages | The open outages on the base map of Utrecht: the districts, the feeders, the transformers and the outages with their labels, the layers with their colours beside the map, and the filter above it. |
| `notebook.png` | Atlas Platform → Data analysis → Notebooks → Forecast error analysis | The notebook's code with its comments, highlighted. |
| `query.png` | Atlas Platform → Data analysis → Queries → Peak load by feeder | The SQL query, highlighted. |
| `music-engraving.png` | Atlas Platform → Arts → Mozart - Eine kleine Nachtmusik, KV 525 → Score | The first movement of the serenade engraved as sheet music, its pages one under the other: the four staves of the strings braced, with their instrument names, clefs, key and time, notes, rests, beams, slurs, marks and dynamics; the page and the way the pages show in the row of the breadcrumbs, with the play button; the Toolbox with its notes, rests, articulations and dynamics, and the score's header in the Properties. Nothing selected. |
| `chemistry-structural-formulas.png` | Atlas Platform → Chemistry → Electrolyte of the grid batteries | The molecules of a lithium-ion battery's electrolyte drawn as skeletal formulas, each with its title, formula and molar mass under it: rings with their double bonds inside, heteroatoms labelled with their hydrogens and charges; the Toolbox with its elements, bonds, rings, groups and molecules, and Ethylene carbonate selected, with its formula, masses, rings and SMILES in the Properties. |
| `owl-ontology.png` | Atlas Platform → Ontology → Grid ontology | The grid ontology as Protégé shows one: the tabs of the ontology, its classes, properties, individuals and datatypes in the row of the breadcrumbs; the class hierarchy under owl:Thing with Substation marked, and beside it what the ontology says of it: its label and definition, its superclass and restrictions (has feeder some Feeder), the classes it is disjoint with and its instances; the Toolbox with the sorts of entity, and Substation in the Properties. |
| `csharp-console-application.png` | Atlas Platform → Applications → Console client | The canvas of the application: its program and the groups of its commands and its client, with the cards of what they hold and the arrows between them. |
| `csharp-file.png` | Atlas Platform → Applications → Console client → Program | The C# program, highlighted, with its numbered lines. |
| `python-project.png` | Atlas Platform → Applications → Reading collector | The canvas of the Python project: the collector and its tests, with the cards of what they hold. |
| `python-file.png` | Atlas Platform → Applications → Reading collector → Collector → Head-end client | The Python module, highlighted, with its numbered lines. |
| `mobile-app.png` | Field Service App → Technician app | The canvas of the mobile app: the group of its screens and its theme. |
| `geojson-data.png` | Atlas Platform → Data analysis → Map data → Substations | The substations as points with their names on the base map of Utrecht; the Toolbox with its drawing tools. |
| `graph-query.png` | Atlas Platform → Ontology → Grid knowledge graph → Large transformers | The graph query above its result: the substations, feeders, transformers and their ratings as a table, and Run. |
| `graph-view.png` | Atlas Platform → Ontology → Grid knowledge graph → Network of Lage Weide | The network of one substation as a graph, from the substation down to its service points, each kind of node in its colour, with the query and the legend above it. |
| `knowledge-graph.png` | Atlas Platform → Ontology → Grid knowledge graph | The nodes of the graph as a table, each with its type and the numbers of relations it has, and the types as tabs above them. |
| `ontology-model.png` | Atlas Platform → Ontology → Asset model | The entity types of the asset model as boxes with their attributes, and the relations between them. |
| `data-pipeline.png` | Atlas Platform → Ingestion → Pipelines → Meter readings to Bronze | The steps of the pipeline from its sources to its sinks, each with its kind and colour, one marked with a problem; the Toolbox with the kinds of step. |
| `schema.png` | Atlas Platform → Schemas → Source schemas → Meter reading | The schema as a form: its format, version and compatibility, what uses it, and its fields with their types, constraints and where they map to in the ontology. |
| `data-source.png` | Atlas Platform → Ingestion → Sources → Smart meter readings | The source as a form: its connection, schedule and credentials, its format and schema, the pipeline it feeds and its owner. |
| `vocabulary.png` | Atlas Platform → Ontology → Vocabularies → Asset types | The vocabulary in Turtle, highlighted. |
| `environment.png` | Atlas Platform → Delivery → Environments → Production | The environment as a form: region, tier, replicas and address, and how it is released to. |
| `release-pipeline.png` | Atlas Platform → Delivery → Release pipelines → Deploy to production | The stages of the release from its artefacts to shifting the traffic, the approval gate marked; the Toolbox with the kinds of stage. |
| `markdown-editor.png` | Atlas Platform → Documentation → Architecture overview | The document as rich text, edited in place: the formatting bar, headings, paragraphs, a list and code. |
| `website-bookmark.png` | Atlas Platform → Documentation → Smart grid | The Wikipedia article on smart grids, filling the document area, with the Reload and Open in Browser symbol buttons beside the breadcrumbs; the URL in the Properties. The machine that takes it must reach en.wikipedia.org. |
| `causal-loop-diagram.png` | Smart Charging Strategy → Explore → Congestion dynamics | The variables of the congestion and the causal links between them, with their polarities and the loops marked as reinforcing or balancing. |
| `dependency-graph.png` | Smart Charging Strategy → Plan → Rollout dependencies | The steps of the rollout and what each depends on, from left to right, each in its state. |
| `organization-structure.png` | Atlas Platform → Delivery → Teams | The teams of the platform under their divisions, each with its lead, the logical units beside them in dashed purple, and the lines of membership and of working together across the tree. |
| `sankey-diagram.png` | Atlas Platform → Data analysis → Energy flows | A year of energy from its sources on the left, through thermal generation and the two grids, to who uses it on the right: each node a bar with its name and value, each flow a band as thick as what it carries, in the colour of the node it leaves. |
| `knowledge-table.png` | Atlas Platform → Delivery → Release work | The work of the releases as a table: name, release, state, area and owner as labels and people, the days left, and the totals under the columns. |
| `hype-cycle-graph.png` | Smart Charging Strategy → Explore → Technology hype cycle | The technologies as bars through the phases of the hype over the years, with the events on them and the filter by tag above. |
| `mind-map.png` | Smart Charging Strategy → Explore → Charging options | Smart charging in the middle with its branches to both sides, each branch in its colour. |
| `hierarchical-requirements.png` | Smart Charging Strategy → Plan → Smart charging requirements | The goals and their requirements as an indented list, each with its id, priority and state. |
| `timeline.png` | Smart Charging Strategy → Plan → Rollout roadmap | The elements and moments of the rollout on the scale of months, with the links between them. |
| `wardley-map.png` | Smart Charging Strategy → Decide → Charging value chain | The components of the value chain from the visible to the invisible and from genesis to commodity, with the links between them. |
| `validation-procedure.png` | Atlas Platform → Quality → Validation procedures → Data quality rules | The rules of the procedure as a table, each with its result, owner and duration, and Run All. |
| `test-suite.png` | Atlas Platform → Quality → Test suites → Portal end-to-end | The cases of the suite as a table, each with its result, owner and duration, and Run All. |
| `web-page.png` | Atlas Platform → Portal → Pages → Home | The home page drawn as it will look, with the Desktop, Tablet and Phone widths above it; the Toolbox with the components that can be placed. |
| `theme.png` | Atlas Platform → Portal → Portal theme | The theme as a form: its colours, fonts and base size, corner radius and density. |
| `typescript-component.png` | Atlas Platform → Components → Live outage map | The canvas of the linked component: its source, tests and stories, with the cards of what they hold. |
| `typescript-file.png` | Atlas Platform → Components → Live outage map → src → OutageMap.tsx | The TypeScript of the component, highlighted, with its numbered lines. |
| `solution.png` | Atlas Platform | The canvas of the whole project: its areas as cards with what they hold, the arrows between them and a note. |
| `area.png` | Atlas Platform → Data analysis | The canvas of an area: its groups as cards with what they hold. |
