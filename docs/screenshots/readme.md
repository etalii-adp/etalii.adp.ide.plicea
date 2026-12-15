# Screenshots

Part of the [README](../../README.md) of Plicea.

The images of Plicea's tools that the tool catalogue at [akmeon.net](https://akmeon.net/tools/?hosts=plicea) shows, and how each was taken, precisely enough that anyone retakes a comparable image after a change of the user interface. When a tool changes so that its image no longer shows what a user sees, retake it.

## How they are taken

- **Source material**: only the example projects of [`examples/`](../../examples/) appear, as the online version of Plicea opens them: the Atlas Platform and the Smart Charging Strategy.
- **App**: the online version of Plicea, built from this repository (`npm ci`, `npm run generate`, `npm run build`) and served from `dist/pages`, with the storage in the page (`?backend=browser`).
- **Browser**: headless Chromium through Playwright, viewport **1600×1000 CSS px, device pixel ratio 1**, the viewport alone, no browser chrome.
- **Theme**: dark. Plicea follows the browser's `prefers-color-scheme`, so the script asks for the dark one.
- **Layout**: the documents the example opens with are closed and so is the Git panel. For each image the Explorer is folded up to the project and opened down to the document, which is the only document open.
- **Maps**: the base map's tiles come from the internet, so the script draws them clear; a map shows its own layers on the canvas alone.
- **Format and budget**: PNG; each image ≤ 300 KB.

[`capture.mjs`](capture.mjs) does all of the above: `node docs/screenshots/capture.mjs` after the build takes every image, and `node docs/screenshots/capture.mjs scribbles.png` takes one. It exits with a code other than 0, naming the image, when a document did not open. Check what each image shows against the table below before committing a retake.

## The images

| Image | Document opened | What must be visible |
|---|---|---|
| `prompt-queue.png` | Atlas Platform → AI → Prompts → Next for the agent | The prompt queue as a list: five prompts with their state icons (one processed, one being processed, three prepared), their type and their text, the Markdown of a prompt drawn as it reads, and the tabs that count the prompts by state. Nothing selected. |
| `cascading-dependency-graph.png` | Atlas Platform → Quality → Outage impact | The services of the platform and the dependencies between them, the Telemetry stream failed in red and marked critical, and what it takes down after it: red where too few inputs keep working, yellow where the service is impaired, green where it holds. |
| `scribbles.png` | Atlas Platform → Documentation → Platform sketch | A hand-drawn sketch of the platform from the smart meters to the portal: shapes, pen and marker strokes, a speech bubble, solid and dashed lines; the Toolbox with its drawing tools, lines and shapes. |
| `html-editor.png` | Atlas Platform → Documentation → Release notes | The release notes as a page that is edited in place: the formatting bar above it, headings, a list and a table, the Desktop, Tablet and Phone widths, and the page's sections in the Properties. |
| `spec-kit.png` | Atlas Platform → Feature specs | The Overview of the project's Spec Kit features: the counts of features, those in progress and done, the share of tasks done, and a card per feature with its number, state and steps. |
| `nato-vector-graphics.png` | Atlas Platform → Data analysis → Map data → Outage response | The overlay of an outage response on its map: the military symbols of the repair crews, the command post, the workshop and the first aid post, drawn with their labels, the dashed area of the response and the line between the sectors; the Toolbox with its drawing tools and symbols, and the NVG version in the Properties. |
| `knowledge-base.png` | Smart Charging Strategy → Decide → Decision log | The decision log as a table of entries: each with its title, its type and status as labels, its owner and its date, and the icon of the item it links to. Nothing selected. |
| `technology-radar.png` | Smart Charging Strategy → Explore → Global technology radar | The technologies on the curve of the hype, from the innovation trigger to the plateau of productivity, each dot coloured by how long until its plateau, as the legend above the curve says. Nothing selected. |
