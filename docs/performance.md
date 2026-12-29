# How fast Plicea answers

Part of the [README](../README.md) of Plicea.

`npm run performance` measures how Plicea answers while a person uses it. It needs the built pages (`npm run build`), opens the online version on the example project Atlas in a browser, and does what a person does with the keys and the pointer, at a person's pace: it opens the project, scrolls the Explorer, opens, moves, zooms and drags diagrams, draws, types in a text and in a table, reads a large requirements document and a music score, opens menus and the Settings, and works with a second person in one mind map.

Nothing of it is in Plicea. Everything is in `test/performance/`, and what watches the page is handed to the browser by the measurement (`watcher.mjs`), so the pages that are measured are the pages that are published.

| File | Holds |
|---|---|
| `walk.mjs` | What is done. A step is one call of `step` with a name; a new one is measured as the others are |
| `watcher.mjs` | What watches the page: the time from an input to the frame that answers it, the time between frames, and what held the frames that took longer than 50 ms |
| `figures.mjs` | What is made of it over the rounds, the limits, and the report |
| `places.mjs` | Where in the sources a function of a built script is |
| `run.mjs` | The rounds, and the files that are written |

The report, `test/out/performance/report.md`, tells for every step how long it took until what was asked for showed, how long the page took to answer an input, how even the frames were and how long the page took no input, each as the median of the rounds. What a person starts to notice is bold: a second until a document shows, a tenth of a second for an answer, 50 ms for a frame of a drag. It then names the functions that ran in the slow frames, and what the page holds in memory after documents were opened and closed. A script of a tool is named without its line, since the packages of the tools have no source maps.

It is no check and fails on no figure, only where a step cannot be done or changes nothing on the page. Leave the computer alone while it runs: a round takes about a minute and a half, and there are three.

- `npm run performance -- --against <pages>` measures another build as well, one round of each in turn, and says what became slower or faster. A difference counts where no round of one build is among those of the other, and by more than two frames and a fifth. Three rounds find what a person would notice; a small difference takes more of them. Figures of two computers, or of two days, say nothing beside each other.
- `npm run performance -- --slow 4` makes the page's own work four times slower, as on a small laptop. The work of the workers is not slowed.
- `npm run performance -- --rounds 1` is a quick look while a step is written.

The Performance workflow (`.github/workflows/performance.yml`) does the same on GitHub for any branch beside `develop`, or beside a branch, tag or commit that is given. It is started by hand only, and its summary is the report.
