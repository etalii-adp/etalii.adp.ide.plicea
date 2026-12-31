# Names

How Plicea names things, so that one thing has one name wherever it is written. A rule here is held by a check where one is named; the others are held by review.

## Spelling

Plicea's own names and text are spelled the way of the United States: color, center, license, gray, labeled, canceled, modeling, analyze, behavior, organization. This holds for the names of the code, its comments, the texts a person reads and these pages alike.

Three sorts of names keep another spelling:

- **A name that is another's.** A name of a format or a platform is written as its maker writes it: `IfcColourRgb` of the IFC schema, `cancelled` of GitHub Actions.
- **A name that people's files hold.** The key `colour` of an `.adp` file, the value `grey` of a Scribbles document and the arguments of the agent's functions were written before this rule. They keep their spelling until what reads them reads both spellings.
- **A word both write the same.** "Catalogue" is the word of ADP's glossary, and a "storey" of a building is not a "story".

`scripts/checks-spelling.mjs`, which `scripts/checks.mjs` runs with every build, refuses a British form in the files of `src/` that are Plicea's own. The names that keep their spelling are listed in `scripts/checks.spelling.json`, each group with why; a name is added there only when it is one of the three sorts above.

## Files of a tool

A tool's files that every tool has are named alike and are in the same folder in every tool ([tools.md](tools.md)). Three of them are held by a check: what a tool offers the agent is `service/agent/agent.ts`, what each of those functions tells beside its name is `service/agent/meta.ts`, and what the tool's pages ask its service is `service/calls/calls.ts`. A library that other tools borrow from keeps to the same places, and hands the code on through its `public.ts`. A file that is something else has another name.

`scripts/checks-folders.mjs` refuses an `agent.ts`, a `meta.ts` or a `calls.ts` of a tool that is anywhere else.

## Labels

- **A line of a menu is in Title Case**, as a JetBrains IDE writes them: Move Up, Hide in View, Copy Hierarchy. The small words (a, an, the, and, or, of, in, on, to, for, with, as, at, by, from) stay small after the first word, and the name of a file stays as it is written. This holds in a context menu, a gear menu, a menu of the title bar and the application menu. `test/unit/menu-labels.test.ts` refuses a line of a menu that is worded otherwise, and one that ends in "..." or "…".
- **Everything else is in sentence case**: the label of a field, a row of the Properties, a heading of the Settings, a button, a message. Only the first word and a proper name begin with a capital: Font size, Check for updates, REST API client.
- **The label of a tool is in sentence case** too, as a person reads it in the Toolbox and in New: Causal loop diagram, Tension graph, Values compass. A name that is another's keeps its capitals: GitHub Actions, Spec Kit, OSM Overpass.
- **Delete takes a thing away for good; Remove takes it out of a set it stays outside of.** A row, a node, a relation or a file is deleted; a project is removed from the list of projects and a sort from a view.

## Words

Plicea uses the words of [ADP terminology](https://github.com/etalii-adp/etalii.adp/blob/develop/docs/terminology.md): a tool is a diagram, a designer or an editor, and what a tool is of is its **tool type**. These pages and the texts a person reads say tool type: the Properties show the tool type of an item, and [kinds.md](kinds.md) lists the tool types of the catalogue.

The files and the code say `kind`, and keep it: `kind:` is the key of every `.adp` file that people have, and `Kind`, `KINDS` and `kind.ts` are named after it. So a tool type is written `kind` wherever it is a key, a name of the code or the name of a file, and "tool type" wherever it is told to a person. The word kind stays free for everything else that has kinds: a kind of step, a setting of kind `entries`.

## Classes of a style sheet

The style sheets of the tools are on one page together. A tool begins the classes of its own with a prefix no other tool has, short and after its name: `pq-` of the prompt queue, `owl-` of the OWL ontology. What the tool kit draws has the kit's classes, which a tool styles only under a class of its own.

`test/unit/tool-styles.test.ts` refuses a class that two tools give a look for the whole page, and a prefix that a second tool begins its own classes with. The tools of a canvas began theirs with `km-`, the prefix of the tool kit's canvas, before this rule, and a few others share one as well; `test/unit/tool-styles.prefixes.json` lists them, and no tool is added to it.
