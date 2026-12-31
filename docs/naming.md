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
