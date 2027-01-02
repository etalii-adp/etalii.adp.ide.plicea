# etalii.adp.ide.plicea

Plicea, where every context unfolds: the host of ADP that gathers a solution's knowledge into one hierarchy that people and agents work in, and opens each part in the specialized tool made for it, so a whole solution is designed and developed as one hierarchy, as the online version of Plicea in the browser and as a program on a person's own computer (`src/core/service/workspace/`). Every ADP tool is a diagram, a designer or an editor; these words, and the specification and definition languages (DISL/DID, DESL/DED, EDSL/EDD), mean what [ADP terminology](https://github.com/etalii-adp/etalii.adp/blob/develop/docs/terminology.md) says they mean, which is their single source.

It lived in etalii.adp's folder `hosts/_experiments/hosted` until 6 December 2026, and was moved here with its history by etalii.adp's spec `103-plicea-website`. `README.md` says how to start and how the code is written, and links the pages of `docs/` that describe each part (the IDE page, where things are, the storage, the program, the tools); `docs/architecture.md` says how the parts fit.

## How work is done here: spec-driven development (GitHub Spec Kit)

Every change starts as a specification, written in [etalii.adp](https://github.com/etalii-adp/etalii.adp) rather than here: this repository has no Spec Kit setup of its own. A feature is `specs/NNN-feature-name/` in etalii.adp, specified, planned and split into tasks with etalii.adp's Spec Kit skills as its `CLAUDE.md` describes; its tasks name files here as `etalii.adp.ide.plicea/...`, and the code arrives here in a pull request of its own. That pull request's description links the feature's folder in etalii.adp and names the etalii.adp commit its tasks were taken from, and the tasks are ticked in etalii.adp only once it is merged. The experiment's earlier specifications (`specs/096-hosted-*` to `specs/102-hosted-*`, and `103-plicea-website`) stay in etalii.adp.

This repository's principles, which every plan for it is checked against, are in etalii.adp's [`.specify/memory/repositories/etalii.adp.ide.plicea.md`](https://github.com/etalii-adp/etalii.adp/blob/develop/.specify/memory/repositories/etalii.adp.ide.plicea.md).

Specs say *what* and *why*; plans say *how*. Do not put implementation choices in a spec.

## A clone of etalii.adp beside this one

Three unit tests hold the code to documents of etalii.adp: `src/tools/adp-users/knowledge-designer/0.0.1/tests/table-query.test.ts` to the Knowledge designer's definition, `test/unit/collaborate-protocol.test.ts` to the contract of spec 102 and `src/tools/languages/language-adp-specifications/0.0.1/tests/adp-specifications.test.ts` to the examples of the languages under `specifications/` and the definitions under `definitions/`. They read them through `test/unit/etalii-adp.ts`, from a clone of etalii.adp beside this one (`../etalii.adp`, as `C:\git\adp` holds them) or from the folder `ETALII_ADP` names. The Build workflow checks etalii.adp's `develop` out beside this repository for them.

## Checks

`npm run check` generates, checks the types, the lint rules (`npm run lint`, `.oxlintrc.json`) and the formatting, and builds the pages and the program. `npm test` runs every test; the Build workflow runs them in eight parts at once (`plicea (unit, program 1, program 2, program 3, pages 1, pages 2, pages 3, pages 4)`), and `npm run test:part -- "pages 1"` runs one part as the workflow does. `test/parts.mjs` is the one list of the tests and says which part runs each: a new test script is added there and nowhere else, and `test/unit/test-parts.test.ts` refuses one that no part names. The job `plicea-large` runs where what it measures changed. The installers and downloads are made in the merge queue and on `develop`, not on a pull request, and that every tool can be taken away (`npm run test:tools`) is checked in full each night by the Tools workflow (`.github/workflows/tools.yml`), on a pull request for the tools it changed. Its `publish` job starts the publication of plicea.net without waiting for the tests of develop, because the required checks are strict: a pull request passed them on the develop it merges into. A full run takes long: run it on a computer of your own or let the pull request's checks run it, and run only what failed while fixing it. Which lines the unit and the browser tests run is measured by `npm run coverage` (`test/coverage/run.mjs`) and the Coverage workflow (`.github/workflows/coverage.yml`), which are started by hand only; the workflow's `coverage` artifact holds the `lcov.info` a SonarQube scan reads. How fast Plicea answers while a person uses it is measured by `npm run performance` (`test/performance/run.mjs`, [docs/performance.md](docs/performance.md)) and the Performance workflow, by hand only as well; nothing that measures is under `src/`. A test that fails now and then is looked into on GitHub's runners with the Diagnose workflow (`.github/workflows/diagnose.yml`): started by hand on any branch, it runs one test command many times on several runners at once, with busy loops beside it where asked, and keeps the logs of the runs that failed.

## Where it is published

Nothing here publishes anything itself. The website at plicea.net is built from this repository's `develop` by the Publish workflow of [etalii.adp.ide.plicea.site](https://github.com/etalii-adp/etalii.adp.ide.plicea.site), which the `publish` job of this repository's Build starts once a change to `develop` passed every check (with the secret `PLICEA_SITE_DISPATCH_TOKEN`), and on its own changes. The former address of the online version, `etalii.net/adp/experiment/hosting/`, only forwards to the same page at plicea.net, so nothing else needs to be dispatched after a merge.

## Branches and delivery

- `develop` is the integration branch.
- Feature work happens on its own branch named `features/<name>`, in its own worktree; a Spec Kit feature's branch is named as etalii.adp's Spec Kit named it, `features/<number>-<name>`. The one exception is `claude/<name>`, which Claude's cloud sessions are handed by their harness.
- A feature branch is never merged locally into `develop`. When its work is done, push the branch from the worktree it was built in to `origin` and open a pull request into `develop`; nothing reaches `develop` except through a pull request.
- Pull requests are merged with a merge commit, never a squash or a rebase, and only once every check of the Build workflow has passed.
- When the pull request is merged or closed, delete the branch locally and on `origin`, and remove the worktree.

## Conventions

- End commit messages written by an agent with a `Co-Authored-By:` trailer naming the model.
- When writing markdown files do not split lines to ensure a maximum line length is honored.
- Names and text are spelled the way of the United States (Peter, 2026-12-31): color, center, labeled. [docs/naming.md](docs/naming.md) says how things are named and which names keep another spelling; `scripts/checks-spelling.mjs` refuses a British form.
- A menu item never ends in "..." or "…", in a context menu, a gear menu, a menu of the title bar or the application menu (Peter, 2026-12-12); `test/unit/menu-labels.test.ts` refuses a `label` that does.
- Every row of tabs, in the IDE and in every tool, tool window and dialog, is the shared `TabStrip` and `Tab` of the tool kit (`src/core/client/portal/tool/kit/controls/tabs.tsx`), styled only by `src/core/client/portal/css/tabs.css`: the open documents' look, with the accent's line under the chosen tab (Peter, 2026-12-13). Never write a tab or a style for one of your own; `test/unit/tabs.test.ts` refuses both. [docs/tools.md](docs/tools.md) says how a row of tabs is made.
