# Writing a tool

This guide is for whoever writes the code of a tool of Plicea with the Tool builder, an agent above all. It says how a tool is made up, what each of its files is for, and how its code calls other tools, libraries and the core of Plicea. Every block of code that begins with the path of a file is a whole file of a working tool: a designer that keeps a list of entries, as `tool_builder_start_code` writes one.

Work in this order:

1. Say what the tool is with `tool_builder_set_details` and `tool_builder_set_applies`: its name, its id, its version, whether it is a diagram, a designer, an editor or none of them, and the files, the folder or the items it applies to. Name the tools and libraries it is made with using `tool_builder_set_need`.
2. Write its first files with `tool_builder_start_code`, or begin from a tool there is with `tool_builder_copy_tool`. What this makes already opens, saves, undoes, is shared and can be used by the agent.
3. Look up what you want to call with `tool_builder_find_api`, and how others did it with `tool_builder_read_source`. Never guess a name.
4. Write the code with `tool_builder_write_files` and `tool_builder_change_file`, a small step at a time: the document first, then its changes, its findings, its page, its agent functions, its tests and its examples.
5. Run `tool_builder_check` after each step, `tool_builder_run_tests` once that is clean, and `tool_builder_try_out` to see what an agent sees and what a function does.
6. Put it in the running Plicea with `tool_builder_load`. Its items open in it at once, and a next `tool_builder_load` takes the place of the one before.

`tool_builder_state` says at any time how far the tool is and what it lacks.

## The files of a tool

The code of a tool is in `<tool>/<version>/` beside its `.adpt` file. A file is found by its name, so the names are fixed; a tool has only those it needs.

| File | Holds |
| --- | --- |
| `tool.ts` | What the tool says of itself. The Tool builder writes it from the `.adpt` file: never change it by hand |
| `package.json` | The same for npm, written by the Tool builder too |
| `document.ts` | The shape of the document of an item, an empty one, and whether a value is one |
| `disk/disk.ts` | How the document is read from its file and written back (`form`) |
| `disk/starter.ts` | What a new item starts with: `newExampleFile` for a person, `newEmptyFile` for the agent, `newFolder` for a kind that is a folder with files |
| `format/*.ts` | What the page and the service share: `edits.ts` changes a document, `findings.ts` says what is wrong with one |
| `client/client.ts` | What the tool says of itself to the page (`ToolClient`) |
| `client/view.ts` | What the page knows before it opens an item: `view` and `shows` |
| `client/opened.ts`, `client/opened.tsx` | The page of an item: what it works out in the `.ts`, what it looks like in the `.tsx` |
| `client/view.css` | Its styles |
| `client/reads.ts` | What keeps the tool from reading a document |
| `client/language.ts` | How the code editor colours its files |
| `service/service.ts` | What the tool says of itself to the service (`ToolService`) |
| `service/agent/agent.ts` | What the agent reads of a document and the functions it changes it with |
| `service/calls/calls.ts` | What the page and the agent ask the service |
| `service/checks/checks.ts` | What is wrong in a file, for the Problems |
| `service/collaborate/collaborate.ts` | How a document is shared with others |
| `worker/worker.ts` | Work that takes long, beside the service |
| `settings-schema.json` | The JSON Schema of the settings an item keeps in its `.adp` |
| `public.ts`, `client/public.ts`, `service/public.ts` | What other tools may take of it, on both sides, on the page alone, and in the service alone |
| `docs/readme.md` | What the tool is for, for the person who uses it |
| `examples/` | Files of the tool: `tool_builder_run_tests` opens each and holds that nothing is wrong with it |
| `tests/*.test.ts` | Its tests |

Three sides read these files. The page takes `client/`, the service takes `service/`, and both take what is beside them. So a file under `client/` never imports one under `service/`, and a file both read touches neither the page (`document`, `window`) nor the computer (`node:fs`).

## Imports and where code comes from

The code is written as if the tool stood in `src/tools/<set>/<tool>/<version>/` of Plicea's sources. The core is `src/core/`, so from `document.ts` it is `../../../../core/`, from `client/view.ts` it is `../../../../../core/` and from `service/agent/agent.ts` it is `../../../../../../core/`. Another tool is `../../../<set>/<tool>/<version>/` from the root of the tool, a folder higher from a deeper file. `tool_builder_find_api` gives the line to write as seen from a file in a folder of the tool, and says which tool to name among the needs.

What may be imported:

- The core: anything `tool_builder_find_api` finds. On the page that is above all the tool kit, `core/client/portal/tool/kit`; in the service the agent kit, `core/platform/service/agent-kit`; on both sides `core/platform/`.
- Another tool: only its `public.ts`, `client/public.ts`, `service/public.ts` and `disk/public.ts`, and only of a tool that is named among the needs.
- The npm packages Plicea lends: `preact`, `preact/hooks`, `yaml`, `parse5`, `saxes`, `@babel/parser`, `@etalii/lark` and the Markdown readers of mdast. No other package of npm can be used; `tool_builder_check` says so.
- The texts of a folder of your tool: `import { texts } from 'folder-texts:./templates'` in `disk/wizard.ts` holds every file of `disk/templates/` by its path from there. Keep each as `<name>.txt`; the name in `texts` is without that ending.

A `.tsx` holds what is drawn and nothing else; what it works out is in the `.ts` of the same name. An import of a type is `import type`. A file imports a `.tsx` with its ending.

The types are checked as strictly as Plicea's own. An element read by its place may not be there: take `list[0]?.name`, or `nth(list, at)` of `core/platform/present` where the code knows that it is. A member that may be left out (`about?: string`) is not given as `undefined`: leave it out, delete it, or hand the object to `stated` of `core/platform/fields`, which leaves out what is undefined.

## The document and its file

The document is plain data: objects, lists, texts, numbers and flags. It is kept in a file git can merge, so new data is YAML, a property to a line, which `yamlForm` reads and writes. Each part people can name has an `id` made by `newShortGuid()` (25 characters, base 36), so that a reference, a selection and a merge still find it when it moves.

```ts
// document.ts
/* What the tool keeps of an item: its entries, in the order they are shown. */
export interface Entry {
  id: string;
  name: string;
  about?: string;
}
export interface ToolDocument {
  entries: Entry[];
}

export const emptyDocument = (): ToolDocument => ({ entries: [] });

export const isToolDocument = (value: unknown): value is ToolDocument =>
  typeof value === 'object' && value !== null && Array.isArray((value as ToolDocument).entries);
```

```ts
// disk/disk.ts
/* The file of an item, in YAML. identified is true for a file that is an .adp of its own, which begins with the id, the
   name and the kind of the item, and false for a file with an ending of its own. */
import { yamlForm } from '../../../../ide/ide-settings/0.0.1/disk/public';
import { emptyDocument, type ToolDocument } from '../document';

export const form = yamlForm<ToolDocument>({ identified: false, empty: emptyDocument });
```

Another format than YAML has a reader and a writer of its own in `format/`, with the same three functions: read the text, write the document, and leave what the tool does not know as it was. The libraries read XML (`library-xml`), TOML (`library-toml`) and grammars (`@etalii/lark`). A tool that works on the text itself, as an editor does, has `applies.text` set, and its document is `{ text }`.

## Changes of a document

Every change is a plain function on the document in `format/edits.ts`, and the page and the agent call the same one, so that both do the same. It changes the document it is given; the page hands it a copy and makes one step of Undo of it.

```ts
// format/edits.ts
/* What changes a document: the page and the agent make every change with these. */
import { newShortGuid } from '../../../../../core/platform/ids';
import type { Entry, ToolDocument } from '../document';

export function addEntry(doc: ToolDocument, name: string, about = '', id: string = newShortGuid()): Entry {
  const entry: Entry = { id, name: name.trim() || 'New entry', ...(about.trim() ? { about: about.trim() } : {}) };
  doc.entries.push(entry);
  return entry;
}
export function setEntry(doc: ToolDocument, id: string, change: { name?: string; about?: string }): void {
  const entry = doc.entries.find(one => one.id === id);
  if (!entry) {
    return;
  }
  entry.name = change.name?.trim() || entry.name;
  if (change.about?.trim()) {
    entry.about = change.about.trim();
  } else if (change.about !== undefined) {
    delete entry.about;
  }
}
export function removeEntry(doc: ToolDocument, id: string): void {
  doc.entries = doc.entries.filter(one => one.id !== id);
}
export function moveEntry(doc: ToolDocument, id: string, to: number): void {
  const at = doc.entries.findIndex(one => one.id === id);
  if (at >= 0) {
    doc.entries.splice(Math.max(0, to), 0, ...doc.entries.splice(at, 1));
  }
}
```

## Problems and checks

A mistake a person has to put right is always shown in the Problems, never in a notice. There are three places to say one:

- `format/findings.ts` has `readsDocument`, which says what keeps the tool from reading a file at all, and `findingsOf`, which says what is wrong with a document it can read. `client/reads.ts` hands the first to the page, and `service/checks/checks.ts` runs the second whenever the file changes, whoever changed it.
- `host.problems.report(item, [{ severity: 'error', message, select }])` on the page says what is wrong while the item is open; an empty list takes it away.
- `host.problems.failed(item, message)` on the page says that something the person did failed.

A finding is a whole sentence that names the part it is about and says what is wrong with it. A function of the agent or a call that cannot do what it is asked throws an `Error` with such a sentence.

## The page of an item

`client/view.ts` loads the page the first time an item is opened. `shows` lists the ways it shows in, in the order of their buttons, the one it opens in last: `text`, `designer`, `canvas`, `diagram`, `table`, `form`, `map`, `graph` or `rich`.

```ts
// client/view.ts
/* What the page knows of the tool before an item of it opens. */
import { later } from '../../../../../core/client/portal/tool/kit';

export const view = later(() => import('./opened.tsx'));
export const shows = ['text', 'designer'] as const;
```

`host.shell.editor` makes the page of a tool with a document. What it is handed gives the tool Undo and Redo, the Toolbox, the Properties, Delete, Select All, sharing and the menus, with no code of its own:

- `View` draws it. It is handed `Shown<T>`: `doc`, the document, never to be changed; `picked` and `pick`, what is chosen; `change(edit)`, which makes a change as one step of Undo; `locked`, true where nothing may be changed, as for a guest; `item` and `host`.
- `empty` makes an empty document.
- `offers` are the groups of the Toolbox, and `add(doc, adding)` adds what a person took from it and answers its id. `adding.entry` is the id of the entry and `adding.at` the place it was dropped at, where there is one.
- `sheet(doc, element, { change, locked })` is what the Properties show of the element that is chosen: `{ icon, title, subtitle, groups }`, each group a title with its rows, each row a label with a control. `typed(value, set, locked)` is a field, `choice(value, options, set, locked)` a list to choose from, and `removes(what, run, locked)` the group with the button that removes it.
- `selection` says how all of it is selected and how what is selected is removed.
- `follow` is needed only where elements are named by their place and not by an id (`followIds`, `followWords`).

`client/opened.ts` and `client/opened.tsx` of the starting code are the example: change those. A diagram starts from `useDiagram` of the kit, which keeps what is selected and renamed, lists what is wrong in the Problems and shares the document with others; where its elements stand where a person puts them and have a name, `namedControls` gives its menus and keys and `DiagramRoom` its surface, as in the Wardley map. A canvas that is no diagram uses `selectingOf`, `useLive`, `Surface`, `ZoomBar` and `curve` of the kit; the starting code of a diagram has them at work.

The host has a face for each part of the IDE: `host.shell` (menus with `menu`, questions with `dialog`, opening with `openDoc` and `openText`, a setting of the tool with `setting` of `host.settings`), `host.hierarchy` (the items of the project), `host.problems`, `host.properties`, `host.toolbox`, `host.collaboration`, `host.links` and `host.service`. Read `src/core/client/contract/host-shell.ts` and `src/core/client/contract/contract.ts` for all of them.

## Looks and styles

The styles of the tool are in `client/view.css`, and every class begins with the id of the tool, so that no other tool's page changes. Never write a colour: use the properties of `src/core/client/portal/css/tokens.css`, which follow the theme, such as `--bg`, `--editor`, `--fg`, `--muted`, `--line`, `--accent`, `--hover`, `--sel`, `--red` and `--green`. What Plicea draws already is used as it is: a button is `class="btn"`, a row of tabs is `TabStrip` with `Tab`, a panel at the side is `Side`, a border that is dragged is `Sash`, what is being worked on is `InfinitySpark`, and an empty page is `Nothing`. An icon is `ico('name')` of ide-symbols.

A label is short and says what it does, with capitals as in a title: Add Entry. An entry of a menu never ends in dots.

## Agent functions

Whatever a person can do in the tool, the agent can do as well. `service/agent/agent.ts` holds an `AgentForm`: `describe`, which says the document in words with the names and ids the functions take, and `functions`, each made by `agentFunction(name, description, parameters, required, run)`. `withMeta` gives each its title, what it does (`reads`, `adds`, `changes` or `removes`) and an example.

- Every parameter has a type and a description. A list is a list of objects with typed members and never a text of JSON.
- A required text that is empty counts as missing, so a parameter that may be empty is optional.
- A parameter is not called `item`: Plicea adds that one itself.
- An element is named by its name or its id, which `namedIn` finds, with a sentence for a name that is not there.
- `run` changes a copy (`copyOf`) and answers `{ document, said, label }`: the document, what was done in a sentence, and the name of the step of Undo.

```ts
// service/agent/agent.ts
/* What the tool offers the agent: the document in words, and the functions that change it. */
import { nth } from '../../../../../../core/platform/present';
import type { AgentForm, AgentFunction } from '../../../../../../core/platform/service/agent';
import { agentFunction, copyOf, namedIn, numberArg, textArg, withMeta } from '../../../../../../core/platform/service/agent-kit';
import { form } from '../../disk/disk';
import type { Entry, ToolDocument } from '../../document';
import { addEntry, moveEntry, removeEntry, setEntry } from '../../format/edits';
import { findingsOf } from '../../format/findings';

const ENTRY = { type: 'string', description: 'The entry, by its name or its id.' } as const;
const NAME = { type: 'string', description: 'What the entry is called.' } as const;
const ABOUT = { type: 'string', description: 'What the entry is about, in a sentence or two.' } as const;

const entryOf = (doc: ToolDocument, named: string): Entry =>
  nth(
    doc.entries,
    namedIn(
      doc.entries,
      named,
      'entry',
      one => one.id,
      one => one.name,
    ),
  );

export const describe = (doc: ToolDocument): string =>
  [
    `Entries (${doc.entries.length}):`,
    ...doc.entries.map((one, at) => `${at + 1}. "${one.name}" (id ${one.id})${one.about ? `: ${one.about}` : ''}`),
    ...findingsOf(doc).map(one => `Wrong: ${one}`),
  ].join('\n');

const functions: ReadonlyArray<AgentFunction<ToolDocument>> = [
  agentFunction('add_entry', 'Adds an entry at the end.', { name: NAME, about: ABOUT }, ['name'], (before, args) => {
    const document = copyOf(before);
    const { id, name } = addEntry(document, textArg(args, 'name'), textArg(args, 'about', true));
    return { document, said: `Added "${name}" (id ${id}).`, label: 'Add Entry' };
  }),
  agentFunction(
    'set_entry',
    'Changes the name or the text of an entry. What is left out stays as it is.',
    { entry: ENTRY, name: NAME, about: ABOUT },
    ['entry'],
    (before, args) => {
      const document = copyOf(before);
      const { id } = entryOf(document, textArg(args, 'entry'));
      setEntry(document, id, {
        ...(args.name === undefined ? {} : { name: textArg(args, 'name') }),
        ...(args.about === undefined ? {} : { about: textArg(args, 'about', true) }),
      });
      return { document, said: `Changed "${entryOf(document, id).name}".`, label: 'Change Entry' };
    },
  ),
  agentFunction(
    'move_entry',
    'Puts an entry at another place in the list.',
    { entry: ENTRY, to: { type: 'integer', minimum: 1, description: 'The place it gets, from 1.' } },
    ['entry', 'to'],
    (before, args) => {
      const document = copyOf(before);
      const { id, name } = entryOf(document, textArg(args, 'entry'));
      moveEntry(document, id, (numberArg(args, 'to') ?? 1) - 1);
      return { document, said: `Moved "${name}".`, label: 'Move Entry' };
    },
  ),
  agentFunction('remove_entry', 'Removes an entry.', { entry: ENTRY }, ['entry'], (before, args) => {
    const document = copyOf(before);
    const { id, name } = entryOf(document, textArg(args, 'entry'));
    removeEntry(document, id);
    return { document, said: `Removed "${name}".`, label: 'Remove Entry' };
  }),
];

export const agent: AgentForm<ToolDocument> = {
  name: 'entries',
  about: 'a list of entries',
  read: source => form.text.read(source) as ToolDocument,
  write: (doc, was) => form.text.write(doc, was),
  describe,
  functions: withMeta(functions, {
    add_entry: { title: 'Add an entry', effect: { does: 'adds' }, examples: [{ name: 'First', about: 'What it is.' }] },
    set_entry: { title: 'Change an entry', effect: { does: 'changes' }, examples: [{ entry: 'First', name: 'Start' }] },
    move_entry: { title: 'Move an entry', effect: { does: 'changes' }, examples: [{ entry: 'First', to: 2 }] },
    remove_entry: { title: 'Remove an entry', effect: { does: 'removes' }, examples: [{ entry: 'First' }] },
  }),
};
```

## The service and its calls

What needs more than the document goes through the service: other files of the project, a command, the network, a secret. The page asks with `host.service.call(item, name, args)`, and each call says the arguments it takes, which are held before it runs. `agent` makes the call a function of the agent as well, `looked: true` lets a guest of a collaboration have it answered.

A guest of a collaboration who does not have the tool gets it from the host once they agree: `client.js`, `service.js` and `style.css` of the loaded version, with those of the tools it needs that Plicea does not come with. The code runs in the guest's browser, so write nothing secret in it. The worker of the tool stays with the host.

```ts
// service/calls/calls.ts
/* What the page asks the service, and the agent too. */
import type { ToolCall, ToolCalls } from '../../../../../../core/platform/service/tool-call';
import { form } from '../../disk/disk';
import type { ToolDocument } from '../../document';
import type { Counted } from '../../format/count';

const count: ToolCall<{ least?: number }, Counted> = {
  title: 'Count the words',
  arguments: {
    type: 'object',
    properties: { least: { type: 'integer', minimum: 1, description: 'Only words of at least so many letters.' } },
  },
  looked: true,
  run: async ({ least = 1 }, host) => {
    if (!host.document || !host.worker) {
      throw new Error('The words are counted where the file of the item can be read.');
    }
    const { entries } = form.text.read(await host.document()) as ToolDocument;
    const text = entries.map(one => `${one.name} ${one.about ?? ''}`).join(' ');
    return host.worker.ask<Counted>('my-tool', { text, least });
  },
  agent: {
    description: 'Counts the words of the entries.',
    meta: { title: 'Count the words', effect: { does: 'reads' }, examples: [{}] },
    said: ({ words }) => `There are ${words} words.`,
  },
};
export const calls: ToolCalls = { count };
```

```ts
// service/service.ts
/* What the tool says of itself to the service. */
import type { ToolService } from '../../../../../core/platform/service/statement';
import { agent } from './agent/agent';
import { calls } from './calls/calls';
import { checks } from './checks/checks';
import { form as collaborate } from './collaborate/collaborate';

export const tool = { collaborate, checks, agent, calls } satisfies ToolService;
```

What the host of a call offers (`ToolServiceHost` in `src/core/platform/service/tool-service.ts`):

- `document()` is the text of the file of the item, `text(address)` another file of the project, `names(folder)` what a folder holds, `address` where the item is.
- `write(label, texts)` writes files of the project as one step of Undo; a text that is `null` takes the file away.
- `setting(key)` and `secret(key)` are the settings of the tool; a secret never leaves the service.
- `kept(name)` and `keep(name, text)` hold what the tool keeps for a person outside the project.
- `io(tool)` runs a command or reaches the network, for a tool that says so with `tool_builder_set_reaches`, and only on a person's own computer: ask `offered` first, and say in a sentence where it cannot be done.
- `push(topic, body)` tells the open pages, which hear it with `host.service.on(type, topic, run)`.
- `worker.ask(tool, asked, { timeoutMs })` has the worker of a tool, by its id, do what takes long.

## Work that takes long

An answer of the service should take a moment. What takes longer, as reading a large file or comparing many, goes in `worker/worker.ts`, which runs beside the service. What it is asked and what it answers is plain data, and it reaches no file and no network: the call reads those and hands them over. It imports files of its own tool alone, and of Plicea and other tools only types, so the call reads the document and hands over what is in it.

```ts
// format/count.ts
/* How many words a text holds. */
export interface Counted {
  readonly words: number;
}
export const countWords = (text: string, least = 1): Counted => ({
  words: (text.match(/[\p{L}\p{N}]+/gu) ?? []).filter(word => word.length >= least).length,
});
```

```ts
// worker/worker.ts
/* The work of the tool that takes long, beside its service. */
import type { ToolWork } from '../../../../../core/platform/service/tool-work';
import { countWords } from '../format/count';

export const work: ToolWork = {
  run: asked => {
    const { text, least } = asked as { text: string; least: number };
    return countWords(text, least);
  },
};
```

## Calling other tools and libraries

A library is a tool that other tools take code of. `tool_builder_list_tools` with the word `library` lists them, and `tool_builder_find_api` with `of` lists what one offers. To use one:

1. Name it among the needs: `tool_builder_set_need` with its id. Without that, `tool_builder_check` refuses the import.
2. Import from its public file. `public.ts` is for both sides, `client/public.ts` for the page alone, `service/public.ts` for the service alone.

Service code of a tool never imports the `service/public.ts` of a tool that is not one of the IDE's: a page loads the service code too, and lends it no such file. Take its `public.ts`.

This reads TOML with the TOML library, which `tool_builder_set_need` with `library-toml` allows:

```ts
// format/toml.ts
/* The names of the tables of a TOML text, read with Plicea's TOML library. */
import { readToml } from '../../../../libraries/library-toml/0.0.1/public';

export const tablesOf = (text: string): string[] => readToml(text).headers.map(one => one.path.join('.'));
```

A tool that is built in the same project can be a need as well: it is found by its id, from its own `.adpt` file, and is loaded before the one that needs it. To make a library, set the tool to be none of the three kinds and to apply to nothing, and say in `public.ts` what others may take.

The tools of the IDE are used in the same way, and nearly every tool needs them: `ide-shell` (the page and the document), `ide-hierarchy` (the items), `ide-properties`, `ide-problems`, `ide-settings` (the settings and `yamlForm`), `ide-symbols` (icons), `ide-collaboration` (sharing), and `ide-agent` and `collaborate` where they are there.

## Settings of the tool

A tool lists the settings a person can change as `settings` of its `client/client.ts`, each a `ToolSetting`: a `key`, a `label`, a `kind` (`choice`, `toggle`, `text`, `secret`, `entries`) and what it is where nobody set it (`fallback`). They are shown under the tool on Settings > Tools, at every level.

```ts
// client/client.ts
/* What the tool says of itself to the page, with a setting of its own. */
import type { ToolClient } from '../../../../../core/client/contract/statement';
import type { ToolSetting } from '../../../../../core/client/contract/types';
import { shows, view } from './view';

const settings: readonly ToolSetting[] = [
  { key: 'numbers', label: 'Number the entries', kind: 'toggle', fallback: false },
];
export const tool = { view, shows, settings } satisfies ToolClient;
```

The page reads one with `host.settings.setting(kind, key)`, where `kind` is the id of the tool, and the service with `host.setting(key)`.

## Tools that are added to items

A tool can work on items of another kind, or on folders, without a kind of its own: set what it applies to to `items` and name the kinds. A person adds it with Add Tool. Its `client/client.ts` has `adds`, each with the kind by the id of its tool (`structure-group` for a folder), the way it shows in and its view, as the starting code has them; its page is handed the item it was added to, and asks its own service with the type of the tool as the last argument: `host.service.call(item, 'look', {}, 'adp/<tool>')`.

## A tool for a folder

A tool can keep its document in a file inside a folder, which is then the item: set what it applies to to `folder` and `holds` to the name of that file, as `.recipes.yaml`. A folder of which the files are found by the tool itself is read with `names` and `text` of the service's host.

## Sharing with others

`service/collaborate/collaborate.ts` says of which parts a document is made, each with a list and a key: two people who change two parts keep both changes, and of two changes of one part the last one holds. So a part is as small as what one person changes at a time, an entry or a thing and not the whole list. A tool that works on the text is shared as text.

## Tests, test data and examples

`tool_builder_run_tests` runs `tests/*.test.ts` and reads every file of the tool under `examples/`. A test is written with `node:test` and `node:assert/strict`, and has no page and no computer: it tests the document, its changes, its findings, the functions of the agent, and what the page works out in its `.ts` files.

Good test data has what goes wrong in practice: an empty document, a long one, a name with quotes, accents and another script, two parts with the same name, a reference to a part that is gone, and a file a person wrote by hand. Put files in `examples/` that a person learns the tool from, with realistic content: each is opened, checked, and written back and read again.

```ts
// tests/count.test.ts
/* How the words of a document are counted. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { countWords } from '../format/count';
import { tablesOf } from '../format/toml';

test('the words of a text are counted, in any script', () => {
  assert.equal(countWords('Één twee, drie').words, 3);
  assert.equal(countWords('a word', 2).words, 1);
  assert.equal(countWords('').words, 0);
});
test('the tables of a TOML text are named', () => {
  assert.deepEqual(tablesOf('[one]\na = 1\n[two.three]\n'), ['one', 'two.three']);
});
```

`tool_builder_try_out` opens a file of the tool as Plicea does, says what the agent would read, and runs one function on it without changing the file. Use it for each function you write.

## Versions, copies and derived tools

A version of a tool is a folder of its own, `<tool>/<version>/`, and an older version stays as it was.

- `tool_builder_new_version` copies the code to the next version and moves the `.adpt` file to it. What changes the file of a document reads the old form as well: a person's files are never left unread.
- `tool_builder_copy_tool` with `as: "derived"` makes a tool of its own from one Plicea comes with, under the id, the name and the endings of the `.adpt` file. It lists what still mentions the old name.
- `tool_builder_copy_tool` with `as: "version"` makes a new version of a tool Plicea comes with. Once it is loaded it takes the place of the one Plicea has, and `tool_builder_unload` brings that one back.

A version is `0.0.1` or `0.1.0-preview.1`. Raise the last number for a correction, the middle one for something new, and the first one where files or public code of the version before no longer fit.

## Loading into the running Plicea

`tool_builder_load` checks and builds the tool and puts it in the Plicea that runs, without a restart; open pages draw again with it. `tool_builder_unload` takes it out. After a change of the code, `tool_builder_load` again: the version that ran is taken out first.

- It works in the program on a person's own computer. The online version of Plicea edits, checks and builds a tool and runs none, because a browser runs no code a page made.
- The code of a tool runs with the rights of the person who started Plicea, so nothing of it runs before a person has said in the Tool builder that the project is trusted. An agent cannot say that: ask the person.
- A tool that is loaded is there in every project of that Plicea until it is unloaded.

`tool_builder_build` with `keep` writes the package into `dist/<tool>@<version>/` beside the `.adpt` file, from where it can be given to others: a person adds the folder that holds such packages on Settings > Tools, and every project of their Plicea has the tool.

## The readme

`docs/readme.md` is for the person who uses the tool: a first sentence that says what it is for, which is also the description of its package, then what can be done with it, how a new one is made, what its file is called, what the agent can do, and what it cannot do. It says nothing of how the tool is built.
