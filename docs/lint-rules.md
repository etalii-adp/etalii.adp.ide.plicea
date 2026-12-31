# Lint rules and the TypeScript guiding principles

Each rule of `.oxlintrc.json`, the rule of etalii.adp's [TypeScript guiding principles](https://github.com/etalii-adp/etalii.adp/blob/develop/docs/typescript-guiding-principles.md) it holds, and how it is held. An error is a rule Plicea keeps; a warning is a rule it does not keep yet, and the findings counted on 21 December 2026 say how far it is. When a warning's findings are all fixed, it becomes an error in `.oxlintrc.json` and here. `npm run lint:warnings` lists them.

| Guide rule | Lint rule | Held as | Findings |
| --- | --- | --- | --- |
| (Plicea's own) | `no-console` | error |  |
| (Plicea's own) | `plicea/linear-regex` | error |  |
| (Plicea's own) | `plicea/reduce-initial-value` | error |  |
| (Plicea's own) | `unicorn/no-object-as-default-parameter` | error |  |
| (Plicea's own) | `plicea/callback-takes-its-own`, `plicea/no-fixed-address`, `plicea/replaced-groups`, `plicea/sort-compare`, `plicea/state-from-callback` | error |  |
| (Plicea's own) | `jsx-a11y/interactive-supports-focus`, `unicorn/no-thenable`, `unicorn/prefer-number-properties` | error |  |
| ADP-API-006 | `typescript/method-signature-style` | error |  |
| ADP-ASYNC-002 | `typescript/no-floating-promises` | error |  |
| ADP-ASYNC-003 | `typescript/no-misused-promises` | error |  |
| ADP-ASYNC-004 | `typescript/await-thenable` | error |  |
| ADP-ASYNC-004 | `typescript/require-await` | error |  |
| ADP-ASYNC-005 | `typescript/return-await` | error |  |
| ADP-CLASS-002 | `typescript/prefer-readonly` | error |  |
| ADP-CLASS-003 | `typescript/explicit-member-accessibility` | error |  |
| ADP-CLASS-005 | `typescript/parameter-properties` | error |  |
| ADP-CLASS-006 | `no-useless-constructor` | error |  |
| ADP-CLASS-009 | `typescript/class-literal-property-style` | error |  |
| ADP-COLLECTION-001 | `guard-for-in` | error |  |
| ADP-COLLECTION-001 | `typescript/no-for-in-array` | error |  |
| ADP-COLLECTION-002 | `plicea/no-asserted-keys` | error |  |
| ADP-COLLECTION-003 | `typescript/prefer-for-of` | error |  |
| ADP-COLLECTION-004 | `typescript/no-array-delete` | error |  |
| ADP-COLLECTION-004 | `typescript/no-dynamic-delete` | error |  |
| ADP-COLLECTION-006 | `typescript/no-misused-spread` | error |  |
| ADP-COLLECTION-007 | `typescript/prefer-includes` | error |  |
| ADP-COLLECTION-007 | `typescript/prefer-string-starts-ends-with` | error |  |
| ADP-COLLECTION-008 | `typescript/prefer-reduce-type-parameter` | error |  |
| ADP-DOC-001 | `plicea/documented-exports` | error | functions and classes; interfaces and types not yet |
| ADP-DOC-002 | `plicea/no-types-in-comments` | error | TypeScript; in JavaScript a comment is the one place for a type |
| ADP-ENUM-001 | `plicea/no-enum` | error |  |
| ADP-ENUM-001 | `typescript/no-namespace` | error |  |
| ADP-ENUM-003 | `typescript/no-duplicate-enum-values` | error |  |
| ADP-ENUM-003 | `typescript/no-mixed-enums` | error |  |
| ADP-ENUM-003 | `typescript/prefer-literal-enum-member` | error |  |
| ADP-ENUM-004 | `typescript/no-unsafe-enum-comparison` | error |  |
| ADP-ERROR-001 | `no-throw-literal` | error |  |
| ADP-ERROR-001 | `typescript/only-throw-error` | error |  |
| ADP-ERROR-002 | `typescript/prefer-promise-reject-errors` | error |  |
| ADP-ERROR-003 | `typescript/use-unknown-in-catch-callback-variable` | error |  |
| ADP-ERROR-004 | `no-empty` | error |  |
| ADP-ERROR-005 | `preserve-caught-error` | error |  |
| ADP-FLOW-001 | `eqeqeq` | error |  |
| ADP-FLOW-002 | `curly` | error |  |
| ADP-FLOW-003 | `typescript/switch-exhaustiveness-check` | error |  |
| ADP-FLOW-004 | `no-fallthrough` | error |  |
| ADP-FLOW-005 | `typescript/no-unnecessary-condition`, by `scripts/conditions.mjs` | error |  |
| ADP-FLOW-006 | `no-debugger` | error |  |
| ADP-FLOW-006 | `no-labels` | error |  |
| ADP-FLOW-006 | `no-sequences` | error |  |
| ADP-FLOW-006 | `no-with` | error |  |
| ADP-FLOW-007 | `no-cond-assign` | error |  |
| ADP-FUNC-002 | `prefer-arrow-callback` | error |  |
| ADP-FUNC-003 | `typescript/no-this-alias` | error |  |
| ADP-FUNC-008 | `typescript/unified-signatures` | error |  |
| ADP-FUNC-009 | `typescript/adjacent-overload-signatures` | error |  |
| ADP-FUNC-014 | `typescript/no-invalid-void-type` | error |  |
| ADP-FUNC-015 | `typescript/no-confusing-void-expression` | error |  |
| ADP-FUNC-016 | `no-empty-function` | error |  |
| ADP-GENERIC-001 | `typescript/no-unnecessary-type-constraint` | error |  |
| ADP-GENERIC-002 | `typescript/no-unnecessary-type-parameters` | error |  |
| ADP-MODULE-001 | `import/no-commonjs` | error |  |
| ADP-MODULE-001 | `typescript/no-require-imports` | error |  |
| ADP-MODULE-001 | `typescript/triple-slash-reference` | error |  |
| ADP-MODULE-002 | `import/no-default-export` | error | What takes a module by its default says so in a comment |
| ADP-MODULE-003 | `typescript/consistent-type-imports` | error |  |
| ADP-MODULE-003 | `typescript/no-import-type-side-effects` | error |  |
| ADP-MODULE-004 | `import/no-mutable-exports` | error |  |
| ADP-MODULE-006 | `typescript/no-extraneous-class` | error |  |
| ADP-MODULE-007 | `no-extend-native` | error |  |
| ADP-MODULE-007 | `no-implicit-globals` | error |  |
| ADP-MODULE-009 | `import/no-cycle` | error |  |
| ADP-NAMING-006 | `plicea/type-names` | error |  |
| ADP-NAMING-007 | `no-underscore-dangle` | error |  |
| ADP-NULL-005 | `plicea/no-null-alias` | error |  |
| ADP-NULL-008 | `typescript/prefer-nullish-coalescing` | error | A logical "or" of booleans is no default and is left |
| ADP-NULL-008 | `typescript/prefer-optional-chain` | error |  |
| ADP-SAFETY-001 | `typescript/no-explicit-any` | error |  |
| ADP-SAFETY-004 | `plicea/no-double-assertion` | error |  |
| ADP-SAFETY-006 | `typescript/no-extra-non-null-assertion` | error |  |
| ADP-SAFETY-006 | `typescript/no-non-null-asserted-optional-chain` | warn | 1 |
| ADP-SAFETY-006 | `typescript/no-non-null-assertion` | error |  |
| ADP-SAFETY-007 | `typescript/no-unnecessary-type-assertion` | error |  |
| ADP-SAFETY-008 | `typescript/ban-ts-comment` | error |  |
| ADP-SAFETY-009 | `typescript/no-unsafe-argument` | error | TypeScript without JSX |
| ADP-SAFETY-009 | `typescript/no-unsafe-assignment` | error | TypeScript without JSX |
| ADP-SAFETY-009 | `typescript/no-unsafe-call` | error | TypeScript without JSX |
| ADP-SAFETY-009 | `typescript/no-unsafe-member-access` | error | TypeScript without JSX |
| ADP-SAFETY-009 | `typescript/no-unsafe-return` | error | TypeScript without JSX |
| ADP-SECURITY-003 | `no-eval` | error |  |
| ADP-SECURITY-003 | `no-implied-eval` | error |  |
| ADP-SECURITY-003 | `no-new-func` | error |  |
| ADP-SECURITY-003 | `typescript/no-implied-eval` | error |  |
| ADP-SECURITY-004 | `plicea/no-html-as-text` | error | also in `scripts/` and `test/` |
| ADP-SECURITY-006 | `typescript/no-base-to-string` | error |  |
| ADP-TYPE-001 | `typescript/no-inferrable-types` | error |  |
| ADP-TYPE-002 | `typescript/explicit-module-boundary-types` | error |  |
| ADP-TYPE-003 | `typescript/consistent-type-assertions` | error |  |
| ADP-TYPE-005 | `typescript/consistent-type-definitions` | error |  |
| ADP-TYPE-006 | `typescript/array-type` | error |  |
| ADP-TYPE-007 | `typescript/consistent-indexed-object-style` | error |  |
| ADP-TYPE-008 | `typescript/no-empty-object-type` | error |  |
| ADP-TYPE-008 | `typescript/no-unsafe-function-type` | error |  |
| ADP-TYPE-008 | `typescript/no-wrapper-object-types` | error |  |
| ADP-VAR-001 | `no-var` | error |  |
| ADP-VAR-001 | `prefer-const` | error |  |
| ADP-VAR-002 | `one-var` | error |  |
| ADP-VAR-005 | `no-array-constructor` | error |  |
| ADP-VAR-005 | `no-new-wrappers` | error |  |
| ADP-VAR-005 | `no-object-constructor` | error |  |
| ADP-VAR-006 | `typescript/prefer-as-const` | error |  |
| ADP-VAR-007 | `no-implicit-coercion` | error |  |
| ADP-VAR-007 | `radix` | error |  |
| ADP-VAR-008 | `typescript/restrict-template-expressions` | error |  |

`npm run lint` reads `src/`, `scripts/`, `test/`, `.github/select-tests.mjs` and `docs/screenshots/`. `scripts/` and `test/` have a configuration of their own (`scripts/.oxlintrc.json`, `test/.oxlintrc.json`), with the rules that hold there too: `curly` (ADP-FLOW-002) in both, and `typescript/no-floating-promises` (ADP-ASYNC-002) in `test/` and in the tools' `tests/`, and `plicea/documented-exports` (ADP-DOC-001) in both (Peter, 2026-12-24). Both also have the rules of 26 December 2026: `typescript/require-await`, `typescript/consistent-type-assertions`, `typescript/no-base-to-string`, `typescript/no-dynamic-delete`, `typescript/no-invalid-void-type`, `typescript/prefer-includes`, `typescript/prefer-string-starts-ends-with`, `typescript/no-require-imports`, `import/no-commonjs`, `no-underscore-dangle`, `prefer-const` and `plicea/type-names`. In a test file, a test or suite of `node:test` (`test`, `describe`, `before` and the others) is the one call whose promise may stand alone, because the runner awaits it; every other promise there is awaited, taken with `.catch` or let go with `void`.

`plicea/documented-exports` (`scripts/lint-rules.mjs`) refuses an exported function or class with no comment above it that says what it is for (Peter, 2026-12-24); a `/* */` comment counts as well as a `/** */` one, as everywhere in Plicea. The heading of a part of a file (`/* ---- sorting ---- */`) says nothing of the export under it, and does not count (Peter, 2026-12-28). The second signature of an overloaded function shares the comment of the first, and a declaration file (`.d.ts`, `.d.mts`) leans on the comments of the module it declares. It holds for interfaces and types too once they are written, with `{ "kinds": [...] }` in `.oxlintrc.json`.

`typescript/no-unnecessary-condition` (ADP-FLOW-005) is run by a script of its own, `scripts/conditions.mjs`, as the last part of `npm run lint` (Peter, 2026-12-26). The compiler gives an entry of a list or a record the type of what it holds, also where there may be none, so the rule would refuse the guards such a read needs. The script runs it with `noUncheckedIndexedAccess` on a copy of the sources, where an entry may be missing, and with every file named: a `page.tsx` beside a `page.ts` is in no pattern of a `tsconfig.json`, and Oxlint reads it without its types. Where a type says that something is there and it may be missing after all, as the clipboard of a browser or what is read from a file, the code says so with `perhaps` (`src/core/platform/present.ts`); a switch that a callback turns is made with `false as boolean`, since the compiler holds it to be false otherwise; and a signal is asked again after an await with `isAborted` (`src/core/platform/aborted.ts`).

Eight rules of the guide were cleared and made errors on 27 December 2026 (Peter), in `src/`, `scripts/` and `test/` alike: ADP-SAFETY-007, ADP-SAFETY-009, ADP-NULL-005, ADP-NULL-008, ADP-FUNC-015, ADP-FUNC-016, ADP-CLASS-005 and ADP-TYPE-006. Three of them leave something:

- `typescript/no-unsafe-*` (ADP-SAFETY-009) does not read `.tsx` files and JavaScript: Oxlint takes the elements of Preact for `any`, and JavaScript has no types to go by. A script that a test imports has a declaration file beside it (`scripts/frame.d.mts`), and what `JSON.parse` gives is said once, with `as`, where it is read.
- `plicea/no-null-alias` (ADP-NULL-005, `scripts/lint-rules-guide.mjs`) refuses a type by a name that also stands for `null` or `undefined`. It leaves a union that holds `false` too, which is what a list leaves out, and five types whose `null` is a value that a file writes, as JSON does; each says so in a comment above it.
- `typescript/prefer-nullish-coalescing` (ADP-NULL-008) leaves `a || b` between booleans. Where an empty text or a zero counts as nothing too, the code says so with a helper below.

Nineteen more were cleared on 27 December 2026 (Peter) and hold in `src/`, `scripts/` and `test/` alike: ADP-API-006, ADP-ASYNC-003, ADP-COLLECTION-002, ADP-COLLECTION-003, ADP-COLLECTION-006, ADP-DOC-002, ADP-ENUM-001, ADP-ERROR-003, ADP-ERROR-004, ADP-ERROR-005, ADP-FLOW-006, ADP-MODULE-002, ADP-MODULE-003, ADP-MODULE-006, ADP-SAFETY-004, ADP-TYPE-005, ADP-VAR-007 and ADP-VAR-008 by the linter, and ADP-CONFIG-002 by the compiler: `tsconfig.json` sets `exactOptionalPropertyTypes`, under which a member that may be left out is not one that may be `undefined`, and `noUncheckedIndexedAccess`, under which an element of a list or a record may not be there. Every other `tsconfig.json` extends that one. Those of `plicea/` are in `scripts/lint-rules-guide.mjs`; the rules that go by types leave JavaScript, which has none.

Where one of these rules refuses what the code means, a helper says it once:

| Instead of | Write |
| --- | --- |
| `String(value)` of a value of no known type | `asText(value)` of `src/core/platform/texts/as-text.ts`: a text as it is, anything else as JSON, and nothing for a value that is not there |
| `delete table[key]` with a key that is worked out | `drop(table, key)` of `src/core/platform/drop.ts`, or a `Map` where the table is never written to a file |
| `value as unknown as Item` | One assertion, or none, where the two types have something to do with each other; `globalThis as typeof globalThis & { ... }` for what a type leaves out; `knownAs<Item>(value)` of `src/core/platform/fields.ts` for an object the lines above have looked at, put together or been given by a package; in a test, `standIn<Item>(value)`, and `insideOf<{ ... }>(value)` for what a class keeps to itself |
| `object as Record<string, unknown>`, by way of `unknown` | `fieldsOf(object)` of `src/core/platform/fields.ts` |
| `Object.keys(TABLE) as Name[]`, `Object.entries(...) as ...` | `namesIn(TABLE)` and `membersIn(TABLE)` of `src/core/platform/fields.ts` |
| `{ ... } as Item` | A type on the variable or on what the function returns; in a test, `standIn<Item>({ ... })` of `test/support/stand-in.ts` for an object that holds only what the test needs |
| `text \|\| other`, where an empty text counts as nothing | `nonEmpty(text) ?? other` of `src/core/platform/present.ts`, and `nonZero(number) ?? other` for a zero |
| `points[at - 1]`, where the code knows that the place is in the list | `nth(points, at - 1)` of `src/core/platform/present.ts`, which is an error for a place that is not; where nothing may be there, `points[at]?.x` or `points[at] ?? other` |
| `const [name, value] = line.split('=')`, where the list is known to be that long | `leading(line.split('='), 2)` of `src/core/platform/present.ts`; where it may be shorter, `const [name = '', value] = ...` |
| `{ title: titleOf(item) }`, where `title?` may be left out and the value may be `undefined` | `stated({ title: titleOf(item) })` of `src/core/platform/fields.ts`, which leaves it out, or `title?: string \| undefined` where the two mean the same |
| `Object.assign({}, ...records)` | `joined(records)` of `src/core/platform/texts/joined.ts`, which keeps their type |
| `require()` | `import`; only the preload script of the desktop app is CommonJS, as Electron runs it as nothing else |

ADP-DEPEND-002 of the architecture principles is held by `scripts/checks.mjs`, as an error, because no lint rule says it (`twoWayIn`: no two folders import each other; a shape both use goes in a folder below them, as `src/core/platform/`).

ADP-STRUCTURE-005 is held by `scripts/checks-long.mjs`, which `scripts/checks.mjs` runs: a file of `src/` has at most 400 lines, tests and generated files left out, and without exceptions since 28 December 2026. Split a file where it has two parts: a long class into a chain of classes that each add one part, the state of a module into one object in a file of its own, a long list into the lists it is made of.

Fifteen more of the architecture principles are held since 28 December 2026 (Peter):

| Principle | Held by | Instead |
| --- | --- | --- |
| ADP-RUNTIME-006, no error is swallowed | `plicea/no-silent-catch` (`scripts/lint-rules-architecture.mjs`), in `src/` but its tests | `ignored('<where>')` of `src/core/log.ts`, which writes the error down at the lowest level and answers nothing |
| ADP-DEPEND-005, no module hands out an instance others change | `plicea/no-shared-instance`, in `src/` but its tests | functions that read and change what the module keeps; a list that never changes is a `ReadonlyMap`, a `ReadonlySet` or a readonly array |
| ADP-BOUNDARY-008, one module for each way out | `scripts/checks-outside.mjs`, which `scripts/checks.mjs` runs | `src/core/files.ts` for the file system, `src/core/network.ts` for the network and `src/core/browser-kept.ts` for what a browser keeps; a tool asks ide-io |
| ADP-BOUNDARY-007, a tool reaches Plicea through its faces alone | `scripts/checks-boundary.mjs` with `scripts/checks.boundary.json`, which lists no tool any more: what is left are the entry points that hand the core its tools | the face of a system tool, or what the platform hands the tool |
| ADP-CROSSCUT-005, errors are told in one way | `test/unit/toasts.test.ts`: every toast is listed with what it says, and none speaks of an error | `failed()` of `src/core/client/portal/ide/failed.ts` or `host.problems.failed`; a dialog and the Projects page say it in themselves |
| ADP-VERIFY-004, a tool's tests are in its folder | `scripts/checks-tests.mjs`, which `scripts/checks.mjs` runs: no test of `test/unit/` imports a file of a tool's `client/` or `service/` | the tool's own `tests/`, with the helpers of `test/support/` |
| ADP-RUNTIME-001, the environment is read in one place and checked as the program starts | `plicea/environment-in-one-place`: `process.env` stands in `src/core/environment.ts` alone; build scripts, which run outside the program, may read their own | `environment()`, or a variable with a name of its own there; `faultIn` says what is wrong with it, and the program does not start |
| ADP-DEPEND-006, importing a module does nothing | `plicea/no-act-on-import`, in `src/` but its tests and scripts: no listener, no timer and no change of the page or the window at the top of a module that exports something | a function with a name, which the entry point calls (`startPage`, `startShell`, `boot`, `start`); a program that nothing imports may call what it is there for |
| ADP-CROSSCUT-006, every file a tool owns is checked | `test/unit/tool-checks-owned.test.ts`: a tool type with a document of its own has a check in its `service/checks`, or a reason in that test why it is checked elsewhere | `formChecks`, `rowChecks` and `flowChecks` of `src/tools/base/library-designers` for a tool made of them, or a check of the tool's own |
| ADP-RUNTIME-008, a service stops in order and says it is there | `test/unit/stopping.test.ts` and `test/unit/program.test.ts` | `closesOn` of `src/service/stopping.ts`, and the address `/health` |
| ADP-VIEW-001, a template holds markup and nothing else | `plicea/template-holds-markup`, in every `.tsx` file | a helper, a constant or a function that does something is in the module beside the template, or in `<name>-shared.ts` where both read it |
| ADP-VIEW-003, a component's state is beside its template | `plicea/hook-beside-template`, in every `.tsx` file | a hook named for the component, in the module beside it, which calls the hooks of Preact |
| ADP-VIEW-007, a reusable element of the interface is one shared component | `plicea/one-dropdown` for a dropdown, `test/unit/tabs.test.ts` for a row of tabs | `Dropdown`, `Tab` and `TabStrip` of the tool kit |
| ADP-PLUGIN-009, a tool loads what it draws once it is opened | `scripts/checks-lazy.mjs`, which `scripts/checks.mjs` runs: no `client/view.tsx`, and no import of `client/opened` that is reached from the tool's `client.ts` | `opened.ts` and `opened.tsx`, handed over by `view.ts` with `later(() => import('./opened.tsx'))` |
| ADP-BOUNDARY-004, a module names what it offers | `plicea/listed-exports`: no `export *` | `export { asked, type Asked } from './asked'` |
| ADP-STRUCTURE-002, the folders of a tool are the same in every tool | `scripts/checks-folders.mjs`, which `scripts/checks.mjs` runs: no `model/`, `api/`, `ui/` or `test/`, and no `agent.ts`, `meta.ts` or `calls.ts` outside `service/agent/` and `service/calls/` ([naming.md](naming.md#files-of-a-tool)) | `format/`, `service/`, `client/` and `tests/` ([tools.md](tools.md#the-tools)) |
| ADP-STRUCTURE-006, a folder that fills up is grouped | `scripts/checks-folders.mjs`: at most 15 files of code in a folder of `src/`, its own folders and tests left out | a folder for what belongs together, named for it |
| ADP-STRUCTURE-008, a folder is named for what its files are for | `scripts/checks-folders.mjs`: no `common/`, `shared/`, `utils/`, `helpers/`, `lib/` or `misc/` | the word for what is in it. A module that tools take keeps its former name for tools made before, in `src/core/loader/formerly-lent.json` |
| A name is spelled the way of the United States ([naming.md](naming.md)) | `scripts/checks-spelling.mjs`: no British form in a name or a text of `src/`, but the names `scripts/checks.spelling.json` lists with why | `color`, `center`, `labeled` |
| A line of a menu is in Title Case and ends in no "..." ([naming.md](naming.md#labels)) | `test/unit/menu-labels.test.ts`: every `label` of an object that has an `action`, a `submenu` or a `later` | `Move Up`, `Hide in View` |
| A tool begins its own classes with a prefix no other tool has ([naming.md](naming.md#classes-of-a-style-sheet)) | `test/unit/tool-styles.test.ts`, but the tools `test/unit/tool-styles.prefixes.json` lists | `pq-`, `owl-` |
| A function of the agent begins with the verb every tool says ([naming.md](naming.md#functions-of-the-agent)) | `test/unit/agent-meta.test.ts`: no `update_`, `get_`, `delete_`, `create_`, `copy_` and the like, and `add_`, `remove_`, `read_`, `set_` do what they say | `add_notes`, `duplicate_elements` |
| The id of a tool says a technology with one word, and `ide-` is the system tools' ([naming.md](naming.md#ids-of-a-tool)) | `scripts/checks-folders.mjs`: no `tscript`, `ts`, `js` or `net` in the name of a tool's folder, and no `ide-` outside `src/tools/ide/` | `code-dotnet-solution`, `source-typescript` |

`plicea/no-html-as-text` (ADP-SECURITY-004, `scripts/lint-rules-security.mjs`) refuses `innerHTML`, `outerHTML`, `insertAdjacentHTML` and `document.write`, which read a text as markup: a text goes in `textContent`, an element is made or cloned, and what Preact draws needs none of them. A page kept as a text, as the flow page of the causal loop diagram, is not seen by the linter; `flow-page.test.ts` holds that every text of the diagram goes through its `esc` there.

ADP-CONFIG-003 of the guiding principles is held by the compiler: `tsconfig.json` sets `verbatimModuleSyntax` and `erasableSyntaxOnly`, and `test/unit/compiler-options.test.ts` refuses that one is switched off. The enums of the storage contract are therefore generated as JavaScript with their types beside it (`src/core/storage/contract/buf.gen.yaml`).

## What SonarQube finds

These rules of SonarQube are kept out of the code this way (Peter, 2026-12-22, 2026-12-23, 2026-12-26 and 2026-12-27). Those of `plicea/` are in `scripts/lint-rules.mjs`, which Oxlint loads as a plugin, and in the files it brings together: `lint-rules-security.mjs` and `lint-rules-slips.mjs`. All but those of `jsx-a11y/` also hold for `scripts/` (`scripts/.oxlintrc.json`), and `unicorn/prefer-number-properties` for `test/` too; `plicea/linear-regex`, `plicea/reduce-initial-value`, `plicea/callback-takes-its-own`, `plicea/no-fixed-address`, `plicea/no-plain-http`, `plicea/no-guessed-secret`, `plicea/owners-mode`, `plicea/whole-program-path`, `plicea/no-equal-fraction`, `plicea/steady-counter` and `unicorn/no-thenable` do not hold for tests, whose texts are their own; `plicea/holds-tests` holds for them alone.

| SonarQube | Held by |
| --- | --- |
| S8786, and S5852 | `plicea/linear-regex`: a regular expression that takes more than linear time on a long text |
| S5850 | `plicea/clear-anchors`: a `^` or `$` that holds for one alternative of a regular expression and reads as if it held for all |
| S6959 | `plicea/reduce-initial-value`: `reduce()` without the value it starts with |
| S7737 | `unicorn/no-object-as-default-parameter`: an object literal as the default of a parameter |
| S1313 | `plicea/no-fixed-address`: an IP address written in the code. This computer (`127.0.0.1`, `::1`), `0.0.0.0` and the ranges kept for documentation are left |
| S2871 | `typescript/require-array-sort-compare`, and `plicea/sort-compare` in `scripts/`: `sort()` that does not say its order |
| S6328 | `plicea/replaced-groups`: `$1` or `$<name>` in `replace()` for a group the expression does not have |
| S6756 | `plicea/state-from-callback`: `setState({ ... })` that reads `this.state`, instead of `setState(before => ...)` |
| S6852 | `jsx-a11y/interactive-supports-focus`: an element with the role of a control that cannot have the focus |
| S7727 | `plicea/callback-takes-its-own`: a function passed by its name to a method that hands it more than it is written for; in a script also a function that was itself handed in, whose parameters nothing there says |
| S7739 | `unicorn/no-thenable`: a field or property named `then`, which `await` takes for a promise |
| S7773 | `unicorn/prefer-number-properties`: `parseInt`, `parseFloat`, `isNaN`, `isFinite` and `NaN` without `Number.` |
| S1244 | `plicea/no-equal-fraction`: `===` or `!==` with a fraction that has no exact value in the computer, as 0.1. 0.5 has one and is left |
| S1751 | `no-unreachable-loop`: a loop that never goes round twice |
| S2187 | `plicea/holds-tests`: a test file that calls no `test()` itself |
| S2245 | `plicea/no-guessed-secret`: `Math.random()` in a module that names a key, a token, a signature or the like |
| S2310 | `plicea/steady-counter`: a `for` loop whose body sets its counter anew. Skipping ahead with `++` or `+=` is left |
| S2612 | `plicea/owners-mode`: `chmod` that gives others than the owner of a file a right to it |
| S4036 | `plicea/whole-program-path`: a program started by its bare name, which the PATH decides on |
| S5332 | `plicea/no-plain-http`: an `http`, `ftp` or `telnet` address. This computer, `example.org` and the like, and the well-known namespaces are left |
| S6324 | `plicea/no-hidden-character`: a control character looked for by itself in a regular expression. A class with a range of them and the start of an escape code are left |
| S6845 | `jsx-a11y/no-noninteractive-tabindex`: `tabIndex` on an element whose role says that nothing is done with it. What scrolls has the role `REGION`, and a surface of its own `SURFACE` (`shared/focus.ts` of the tool kit) |
| S6853 | `jsx-a11y/label-has-associated-control`: a label that neither names its field with `htmlFor` nor holds it |
| S3403 | `scripts/conditions.mjs`, in JavaScript: `===` or `!==` between two things that are never of one type. In TypeScript the compiler refuses it (TS2367) |
| S2999 | The compiler: `new` on what is no constructor is an error of its own (TS2351, and TS7009 for a function) |

A regular expression is slow where two parts of it can take the same characters, or where a run of characters is looked for from every character of that run. It is written so that each character has one place to go:

| Slow | Instead |
| --- | --- |
| `/\s+$/` | `text.trimEnd()` |
| `/\n+$/` | `/(?<!\n)\n+$/`: a run is matched from its start only |
| `/\s*,?\s*x/` | `/\s*(?:,\s*)?x/`: the second run is there only after the comma |
| `/\d+\.?\d*/` | `/\d+(?:\.\d*)?/` |
| `/[^:]*$/` | `text.slice(text.lastIndexOf(':') + 1)` |

A `^` or `$` belongs to the alternative it stands in, not to the whole expression. A group says which of the two is meant:

| Unclear | Instead |
| --- | --- |
| `/^a\|b\|c$/` | `/^(?:a\|b\|c)$/` where it holds for all of them |
| `/dist\/\|\.d\.ts$/` | `/dist\/\|(?:\.d\.ts$)/` where it holds for the last one only |

An address that is only an example, such as what a field holds until a user fills it in, stays, with the reason on its line: `host: '1.1.1.1', // NOSONAR -- what a new request holds in its Host field`. The comment quiets SonarQube and `plicea/no-fixed-address` alike. The name of a namespace that is an `http` address stays the same way: `// NOSONAR -- the name of a namespace, which is never opened`.

`/^a|b$/`, an anchor at each end of two alternatives, finds the start and the end of a text, and is left as it is.

## What Aikido finds

A file is read and written by a path that is put together while running through `src/core/files.ts`, and in the scripts through `scripts/files.mjs`: both refuse a path with `..` in it, which is what Aikido's `ts_generic_path_traversal` asks for (Peter, 2026-12-22).

An object is not written by a key that is worked out (`kept[key] = textOf(value)`) but gathered in a `Map` and made at once with `Object.fromEntries`, which is what silences Aikido's `js_prototype_pollution_recursive_func_call`: it goes by the shape of the code, and reports such a write also where the key was checked right before it. `Object.assign` with a key that is worked out silences it too, but lets `__proto__` through. The keys `__proto__`, `constructor` and `prototype` of a settings file are refused where its keys are read (`pairsOf` of `src/core/disk/settings.ts`), with an error that names them. A hash, or what else `ts_node_timing_attack` points at, is compared with `timingSafeEqual` of `node:crypto` in the program, and with `sameText` of `src/core/platform/texts/same-text.ts` in a page, which has no `node:crypto` (Peter, 2026-12-23).

A secret, a token or a hash is compared with `sameText` of `src/core/platform/texts/same-text.ts`, whose time does not tell how much of a guess was right (`ts_node_timing_attack`; Peter, 2026-12-28). Aikido goes by the name of what is compared, so `plicea/secret-in-steady-time` refuses `===` and `!==` with `password`, `secret`, `token`, `api`, `apiKey`, `auth` or `hash`; what is none of these gets a name that says what it is, as `dialect` for the API a model speaks.

A document or a comment that names a file or a folder of the repository names one that is there: `scripts/checks-paths.mjs`, which `scripts/checks.mjs` runs, refuses a path that is gone.

No style sheet of a tool styles a class of another tool: `test/unit/tool-styles.test.ts` holds it. What the look of several tools is made of is in `src/core/client/portal/ide/css/`.

No file of the repository holds a key to a service, nor data that looks like one (`aws-access-token`): `scripts/checks-keys.mjs`, which `scripts/checks.mjs` runs, looks through every file git has for the keys of Amazon Web Services, GitHub, Anthropic, Slack and Google and for private keys. Base64 that happens to hold one is written as two texts that are joined in the middle of it.

A finding that is wrong is silenced where it is, in a comment right above the line: first the reason, then, as its last line, `nosemgrep:` with the id of the rule. Without the id it would silence every rule, and with a line between it and the code it silences nothing.

```ts
/* Aikido takes every call named open for one that opens a file. This one shows an address in the browser.
   nosemgrep: AIK_ts_generic_path_traversal */
```
