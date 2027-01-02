# The form of a project on disk

A project as files in a folder of a git repository: what a folder holds, what its settings files say, how git merges them, and what counts as an error. Version 0.1, as [spec 096](https://github.com/etalii-adp/etalii.adp/tree/develop/specs/096-hosted-real-files-git/) has it; its contract, [project-on-disk.md](https://github.com/etalii-adp/etalii.adp/blob/develop/specs/096-hosted-real-files-git/contracts/project-on-disk.md), is where a change to the form starts. Section 11, the file of a knowledge table, is as [spec 098](https://github.com/etalii-adp/etalii.adp/tree/develop/specs/098-hosted-knowledge-designer/) has it in its contract, [table-file.md](https://github.com/etalii-adp/etalii.adp/blob/develop/specs/098-hosted-knowledge-designer/contracts/table-file.md), and section 13, the file of a Scribbles document, as [spec 100](https://github.com/etalii-adp/etalii.adp/tree/develop/specs/100-hosted-scribbles/) has it in its contract, [scribbles-file.md](https://github.com/etalii-adp/etalii.adp/blob/develop/specs/100-hosted-scribbles/contracts/scribbles-file.md). The key words **MUST**, **MUST NOT**, **SHOULD** and **MAY** are to be read as in RFC 2119 and RFC 8174.

The modules under `src/core/disk/`, with the `disk/` folders of the tools under `src/tools/` for the documents of one tool, read and write this form, and know neither Node nor a page: the storage in the page and the program that serves a real folder both use them. This is the form the concept's own settings files have. It says nothing of what FBL calls an `.adp` registration and changes nothing of it.

## 1. A project

A project is one folder, its **root folder**, in a git repository, at a branch or a tag. The root folder **MAY** be the repository's own root or any folder below it. Everything of a project is inside its root folder.

The root folder **MUST** hold a file named `.adp` whose `kind` is `adp/structure-solution@0.0.1`, or, for the one project that is the data folder of an administration portal (section 14), `adp/admin-portal@0.0.1`.

```text
atlas-platform/                     the root folder
├── .adp                            the settings of the solution
├── .user.adp                       one person's own; ignored by git
├── .gitignore
├── .gitattributes
├── data/                           an area: a folder element
│   ├── .adp
│   ├── meter-readings/             a data pipeline: kept as the files of a folder
│   │   ├── .adp
│   │   ├── pipeline.did
│   │   ├── mapping.yaml
│   │   └── transform.sql
│   └── outage-report.sql           a query: a file element, entered in data/.adp
└── portal/
    ├── .adp
    └── design-system/              a link: what shows under it comes from elsewhere
        └── .adp
```

## 2. The files a folder has beside its elements

| File | Holds | In git |
| --- | --- | --- |
| `.adp` | The shared settings of the folder's element (section 3) | Committed |
| `.user.adp` | What one person set for themselves there (section 6) | Ignored |
| `preview.cache` | What a tool keeps to show the folder faster | Ignored |
| `.<name>.adp`, as `.dependencies.adp` | What a tool that was added to the folder's element keeps of it; of an element that is a file it is beside that file, as `Program.dependencies.adp` | Committed |

A project's root folder **MUST** also hold:

- `.gitignore`, with the lines `.user.adp` and `preview.cache`. A program that makes a project writes them; a program that opens one without them reports it as a warning and writes nothing.
- `.gitattributes`, with the line `*.adp text eol=lf merge=union` (section 7), which names the settings of a folder and a document that is an `.adp` of its own (section 11) alike. The line `.adp text eol=lf merge=union` of a project made before a document could be an `.adp` names the settings of a folder alone: for `knowledge/risks.adp` git answers `unspecified` by it. It is enough for a project that holds no such document.

## 3. `.adp`: the settings of a folder element

A YAML 1.2 document, in UTF-8 without a byte order mark, with LF line endings, ending in one newline. Its keys, in the order they are written:

| Key | Holds | Written |
| --- | --- | --- |
| `id` | The element's id: a ShortGuid, 25 characters of `0-9a-z` | Always |
| `name` | The element's name, as the person gave it | Always |
| `kind` | The element's tool type with its version, as `adp/structure-group@0.0.1` | Always |
| `icon` | An icon chosen in place of the icon of its tool type | When chosen |
| `color` | A color chosen for its icon in place of the color of its kind: `blue`, `green`, `red`, `yellow`, `purple`, `orange`, `teal` or `muted` | When chosen |
| `view` | `logical` or `files`: how the folder shows to everyone | When not `logical` |
| `showAllFiles` | Whether the files git ignores show too | When `true` |
| `accepts` | The tool types the level takes, each once, as a list on the key's own line | When the level says so itself |
| `tools` | The tools a person added to the element, each named as a tool without its version (`adp/code-dotnet-tests-xunit`), once | When any was added |
| `link` | For a link only: `repository`, `ref`, `root` (section 8) | For a link |
| `children` | The elements of the level (section 4) | When it has any |
| `canvas` | What is on the level's canvas: places, arrows and notes (section 5) | When it has any |
| `from` | For a web page only: where its components come from, in words (section 12) | When it says something |
| `components` | For a web page only: the names of the components that can be added to it, as a list on the key's own line | When it has any |
| `sections` | For a web page only: what is known of each section beside its HTML, a line a section (section 12) | When it has any |

The JSON Schema of each tool type's `.adp` is the `settings-schema.json` at the root of that tool's folder (`src/tools/adp-users/<tool>/<version>/`), with what the tool types of every set share in `src/tools/tools-settings-common-schema.json`; a reader **MUST** check a file against the schema of the tool type it names. A key the schema does not know is an error (section 9): a program does not guess what it means, and does not write a file it cannot read whole.

Lines of comment before the first key are kept when a program writes the file. A comment anywhere else is not.

A writer **MUST** write a key only when the table says so, **MUST** keep the order of the keys, and **MUST NOT** change a file when nothing it holds changed.

Every line of the file is whole by itself: a key with its value, a key that starts a list, or one entry of a list between braces. Only `link` has lines below it, and it has no list. A text is written between double quotes on its line, with a line end in it as `\n`. This is what lets git merge the file line by line (section 7): a line that is whole stays readable wherever a merge puts it.

```yaml
id: 0a1b2c3d4e5f6a7b8c9d0e1f2
name: "Data"
kind: adp/structure-area@0.0.1
accepts: [adp/data-pipeline, adp/data-query-sql]
children:
  - { id: 0c5f1d3e8a9b47d2a6e0f1b2c, folder: meter-readings }
  - { id: 0b7e2a4c9d1f43e8b5a6c7d8e, file: outage-report.sql, name: "Outage report", kind: adp/data-query-sql@0.0.1 }
canvas:
  - { place: 0c5f1d3e8a9b47d2a6e0f1b2c, x: 0, y: 95 }
  - { from: 0c5f1d3e8a9b47d2a6e0f1b2c, to: 0b7e2a4c9d1f43e8b5a6c7d8e }
  - { note: 0d4e5f6a7b8c9d0e1f2a3b4c5, by: "Priya Nair", at: "2026-11-30T16:05:00Z", color: yellow, box: { x: 300, y: -75, width: 250, height: 176 }, text: "**Before the release**\n- [ ] Tariff classes" }
```

## 4. `children`: the elements of a level

A YAML list in block style, each entry one line in flow style. There are three forms of entry, and the second has two uses:

```yaml
children:
  - { id: 0c5f1d3e8a9b47d2a6e0f1b2c, folder: meter-readings }
  - { id: 0b7e2a4c9d1f43e8b5a6c7d8e, file: outage-report.sql, name: "Outage report", kind: adp/data-query-sql@0.0.1 }
  - { id: 0a1b2c3d4e5f6a7b8c9d0e1f2, file: setup.sql, name: "setup.sql", kind: adp/structure-file@0.0.1 }
  - { id: cj8pkwig2c0z648oyjl1ljawa, file: risks.adp }
```

| Form | For | Keys |
| --- | --- | --- |
| A folder element | A child that is a folder with an `.adp` of its own | `id`, `folder`: the folder's name. Its name, tool type, icon, the color of its icon and its tools are in its own `.adp` |
| A file element | A child kept as one file | `id`, `file`: the file's name, `name`, `kind`, `icon` and `color` when chosen, `tools` when any was added, and the keys of its tool type when set |
| A plain file | A file beside the elements that is entered | The keys of a file element, with the file's name as its `name` and `adp/structure-file` as its `kind` |
| A document that is an `.adp` of its own | A child kept as one file `<name>.adp` that says itself what it is, as a knowledge table (section 11) | `id`, `file`: the file's name, and nothing else. Its name, tool type, icon and the color of its icon are in the file itself |

Rules:

- The order of the list is the order of the elements in the level.
- An `id` **MUST** be carried by one element of a project. The `id` of a folder entry **MUST** be the `id` in that folder's `.adp`, and the `id` of the entry of a document that is an `.adp` of its own **MUST** be the `id` in that file.
- `folder` and `file` are names in the folder itself, never a path. A name **MUST NOT** hold `\ / : * ? " < > |` or a control character, end in a space or a dot, be a name Windows reserves (`CON`, `NUL`, `COM1` and the like), or differ from another name in the folder only in case.
- A new element is given the name `rules.ts` makes of its name (`slug`), with the ending of its tool type for a file element.
- The name of a document that is an `.adp` of its own **MUST NOT** be empty before its ending: a file named `.adp` is the settings of a folder.
- A writer adds a new entry as the last line of the list. It rewrites no other line.
- A `kind` or an `accepts` that names a tool type as it was called before (its tool's `formerly`, as `adp/data-geojson` for `adp/data-gis-geojson`) is read as that tool type, with no error, and is written as the tool type is called now the next time the file is written.
- An `accepts` that names a tool type more than once, with a version or without, or as it was called before, is read as naming it once, where it is first named, with no error, and is written so the next time the file is written.
- The keys of its tool type are the properties of `$defs/entry` of the settings schema of its tool (the tool's `settings-schema.json`), as a NATO Vector Graphics file keeps the version of NVG it is read as: `- { id: …, file: outage-response.nvg, name: "Outage response", kind: adp/data-gis-nvg@0.0.1, nvg: 2.0.2 }`. Only a file element carries them, each a text, and only the keys its tool type names: any other key is an error (section 9), as a value the schema does not allow is. A writer writes them after `color`, in the order the schema lists them, and a change of one rewrites the line of that entry alone. Properties shows a row for each, and an empty value takes the key out.
- The tools added to an element are tools that add a way to show it in, as .NET xUnit tests adds Tests to a .NET solution, a .NET project, a group or an area, .NET Sonar analysis adds Analysis to a .NET solution or a .NET project, and .NET C# project structure, whose canvases are elements of a tool type of its own, adds Canvas to a .NET project: such a way, its commands in the context menu and its run configurations show on the elements it was added to alone. A person adds one with Add Tool in the context menu of the element and takes it off with Remove Tool. A file element keeps them in its entry after `color` (`- { id: …, file: Atlas.Grid.slnx, name: "Atlas.Grid", kind: adp/code-dotnet-solution@0.0.1, tools: [adp/code-dotnet-tests-xunit] }`), a folder element in its own `.adp` after `accepts`, and a document that is an `.adp` of its own takes none. A name that is no tool's is an error (section 9).
- A plain file is no element: it shows where the files of the folder show, and never in the hierarchy. The plain files show first among the files beside the elements, in the order of their entries, and the files nobody entered after them in the order of their names.
- A file beside the elements that has the ending of a tool type the level takes **MUST** be entered as a plain file, since it would read as an element of that tool type otherwise. Another file beside the elements is entered only to give it a place among the files.

What is on disk and not in the list:

- A subfolder with an `.adp` that no entry names is an element of the level all the same, after the entered ones, in the order of their names.
- A file `<name>.adp` that no entry names, that reads as a document of a tool type that is kept that way, and whose tool type the level takes is an element of the level all the same, by the id it holds, among those subfolders. One that reads as something else is a file beside the elements, and one that cannot be read is that and an error (section 9).
- Any other file that no entry names is shown as an element of the tool type its ending gives it when exactly one tool type the level takes has that ending, and as a file beside the elements otherwise. Until it is entered its id is made from its path, and is not kept.
- A level takes the tool types its `accepts` names, or else the tool types its own tool type names, or else the tool types any folder takes.
- A tool type that is kept as the files of a folder, as a pipeline is kept as `pipeline.did`, `mapping.yaml` and `transform.sql`, has those files for itself: they are never elements of it, whatever their ending. Its document is the first of them. Of the other files nobody entered, such a folder takes only the tool types its tool type names. A file of such a tool type can be named after the folder: a .NET project is the folder `Atlas.Grid` and its document `Atlas.Grid/Atlas.Grid.csproj`, and a .NET solution the folder `Atlas.Grid` and its document `Atlas.Grid/Atlas.Grid.slnx`. Such an element wraps its folder: it holds what else the folder holds, the Explorer shows every file of the folder under it, and a new name for the folder is a new name for that file too. An element of such a tool type that a level enters as one file, as solutions and projects were kept before they wrapped their folders, is still read as that file.
- An element nobody entered is entered the next time a program writes this `.adp` for any change. A file is entered under the id it goes by, the one made from its path, so that a window that shows it keeps it; where another element carries that id already, as a file that was entered from the same path and moved since, it is entered with a new id. A program **MUST NOT** write an `.adp` only to enter it.

## 5. `canvas`: what is on the canvas of a level

A YAML list in block style, each entry one line in flow style, in the order the entries were put there. There are three forms of entry:

| Form | For | Keys |
| --- | --- | --- |
| A place | Where an element of the level is | `place`: the element's id, `x`, `y` |
| An arrow | A flow from one element of the level to another | `from` and `to`: the ids of the two |
| A note | A note for everyone who opens the level | `note`: the note's own id, `by`, `at`, `color`, `box` with `x`, `y`, `width` and `height`, and `text`: its Markdown |
| An element shown as a note | An element whose tool type can show as a note (a Markdown document, section 15), shown in the place of its card | As a note, with `of`: the element's id, and no `text`: the text is the element's own file |

A writer changes the line of the entry that changed, and adds a new entry as the last line of the list.

An element shown as a note keeps its color, its box, who showed it so and when in its line, as a note does, and its text in its own file: typing in the note changes the file, and a change of the file shows in the note. Its card does not show while the line is there; taking the line out shows the card again, where the note was. A line with `of` and `text` both is an error. A merge can leave two lines `of` the same element: the first one counts, and a person deletes the other by showing the element as a card again. An element that leaves the level takes its line with it, as it does its place and its arrows.

```yaml
canvas:
  - { note: n7c1d2e3f4a5b6c7d8e9f0a1b2, of: arch0000000000000000000001, by: "Priya Nair", at: "2026-12-16T14:00:00Z", color: blue, box: { x: 40, y: 220, width: 320, height: 240 } }
```

## 6. `.user.adp`: what one person set

A YAML document with the same rules of writing. Its keys: `view` and `showAllFiles`, where the person set them for this level, and `canvas`, with the places the person gave the elements for themselves and no other form of entry. Its schema is `#/$defs/userSettings` of the tool type's schema. It is never committed.

## 7. Merging

`.adp` files are merged with git's own `union` merge: where two sides changed the same place, the lines of both are kept. Two people who each change a level therefore merge without a conflict, and so do two people who each change a document that is an `.adp` of its own. This section says what a merge can leave in the settings of a folder; what it can leave in a knowledge table is in 11.7, and what it can leave in a Scribbles document in 13.8.

A union merge can leave what neither side wrote: a list twice, an entry under the other list, the lines between two changes twice. Since every line is whole by itself, all of it can be read. A reader **MUST** read it as follows, and a writer **MUST** write the file clean at its next change:

| Found | Read as |
| --- | --- |
| `children` or `canvas` more than once | One list each, in the order of the file |
| An entry under the other list | What it is by its keys: `folder` or `file` an element, `place` a place, `from` an arrow, `note` a note |
| The same entry twice | One entry |
| The place of one element twice | The last one, where the first was |
| A note with one id twice, with another text, color or box | Two notes: the later one under an id made from what it holds, so that neither person's words are lost |
| Two different entries of one element | An error (section 9) |
| Any other key twice, an entry that is none of the forms, or a document that is not YAML | An error (section 9) |

A merge cannot tell a line one person changed from the line as it was, where the other person added a line right beside it: it keeps both. For an element that is the error of two different entries, which a person repairs by taking the old line out; for a place one of the two holds; for a note both show, and a person deletes the old one. Git by itself would have stopped at a conflict in each of these.

`test/merge/two-clones.mjs` measures this section with git itself: two clones, each changing the `.adp` of one folder, merged ten times, and each changing one knowledge table, a row, a property, a view, a cell or its name, merged ten times more. It also holds the one case a person repairs: two changes of one row, which is the error of that row twice.

## 8. A link

A link is a folder element of the tool type `adp/structure-link@0.0.1`. Its `.adp` has no `children` and no `canvas`, and has:

```yaml
link:
  repository: .
  ref: develop
  root: examples/components/design-system
```

| Key | Holds |
| --- | --- |
| `repository` | The address of a git repository, as `git clone` takes it, `.` for the repository the project is in, or `../<folder>` for the repository in a folder beside that one on the same computer: `../grid-loss-explorer`. No longer path is followed |
| `ref` | A branch or a tag of it. For `.` this **MAY** be left out, and for a repository beside it it **MUST** be: the folder is then read as it is checked out |
| `root` | A folder in that repository, from its root, with `/` between its parts; left out for the repository's root |

What shows under a link is what the `.adp` in that root folder holds, as a project is read. Where the link names a `ref` it is read-only. Where it names none, what shows is the folder itself, and it is changed there as the project's own files are: each change is one of the repository the folder is in, which commits it. In the hierarchy a link shows as the element that `.adp` is: of its tool type, taking what it takes, with its elements, its files and its canvas. The id and the name it shows under are the link's own, and so is its icon where one was chosen for the link. A link **MUST NOT** lead to a folder that holds, or is held by, the project's own root folder at the same commit, directly or through another link.

## 9. Errors

Each of these is an error of the files it names. A program shows it in the error panel, and changes none of those files until it is gone:

| Error | The files it disables |
| --- | --- |
| An `id` that two elements carry | The `.adp` files that carry it, and the two elements |
| A folder entry whose `id` is not the one in the folder's `.adp` | Both `.adp` files |
| The entry of a document that is an `.adp` of its own whose `id` is not the one in that file | The level's `.adp` and the document |
| A document that is an `.adp` of its own that cannot be read (sections 11, 13 and 17), or that names a tool type that is not kept that way | That file: its tool does not open it and nothing writes it |
| An entry whose file or folder is gone | The `.adp` that holds it |
| An `.adp` or `.user.adp` that cannot be read, or that its tool type's schema refuses | That file, and with it adding to, ordering and laying out that level |
| A tool type no tool knows, or a version of it that is newer than the tool | The element |
| A file that holds git's conflict markers, or that git lists as unmerged | That file. Until git is read, the markers are looked for in the settings files and in the files of the elements |
| A file its tool cannot read, and a document that is an `.adp` of its own that holds what its tool does not have (13.10) | That file |
| A web page whose `page.html` or `page.css` is not there or cannot be read, or whose `.adp` names a section `page.html` does not hold (section 12) | The page: no page is drawn from a part of it, and the file that is wrong opens as text |
| A link that cannot be followed, or that leads back to its own project | The link |
| A name that section 4 refuses, found on disk | The element |
| In a data folder (section 14): a user's `.adp` without its account or with an account that lacks a key or names a state that is none, two users with one email, two `account` or two `settings` lines that differ | The user's `.adp`, and the user: it does not sign in until the file is right |
| In a data folder: a repository file with both or neither of `folder` and `outside`, or whose folder is gone | That file |

What the root folder lacks for git, a `.gitignore` or a `.gitattributes` without the lines of section 7, is a warning: it is in the error panel and disables nothing. A project that holds a document that is an `.adp` of its own, and whose `.gitattributes` does not give `*.adp` the attributes `text`, `eol=lf` and `merge=union`, gets that warning too, naming the line `*.adp text eol=lf merge=union`.

A text file's error is repaired in the text itself: the error panel opens such a file as text, which is how a settings file is repaired too, or resolves it as a conflict where it is one. Nothing else writes it.

## 10. Examples

The storage in the page writes the `.adp` and `.user.adp` of every folder of its projects in this form, and the File System view shows them. A unit test checks each against the schema of its tool type.

The four tables of the Smart Charging Strategy example, `risks.adp`, `technologies.adp`, `stakeholders.adp` and `milestones.adp` in `examples/smart-charging-strategy/knowledge/`, are files in the form of section 11, and a unit test holds that each is read and written again as the same bytes.

The six web pages of the examples, Home, Outage map, My usage, Report an outage and Admin console in `examples/atlas-platform/portal/pages/` and the Sign-in page in `examples/components/identity-access/sign-in-page/`, are folders in the form of section 12: an `.adp` with a line for each section, a `page.html` and a `page.css`. A unit test holds that each is read and written again as the same bytes.

## 11. A knowledge table: a document that is an `.adp` of its own

A document that is an `.adp` of its own is one file, `<name>.adp`, in the folder of its level, beside the other documents: it holds what identifies the document (its `id`, `name`, `kind`, `icon` and `color`, as the `.adp` of a folder does) and everything in it. A knowledge table (this section), a Scribbles document (section 13), a cascading dependency graph (section 17) and the tool types section 19 lists are kept this way. Which of them a file is, is said by the `kind` its file names: `src/core/loader/documents.ts` reads what identifies a document, which is the same for all, and reads and writes the rest by the form of that tool type. A file that names another tool type is the error of 11.8.

A document that is an `.adp` of its own is read by its tool, and no person reads it as text first: it is read up to 16 MB, where a file that opens as text is read up to 2 MB. A larger one is the error of 11.8 and of 13.8, and says so: `It is larger than 16 MB, which is the most that is read as a document.` The `.adp` of a folder and `.user.adp` are text as every text is.

A knowledge table holds its properties, its views and its rows. The names and their meaning are those of the Knowledge designer's definition ([`definitions/designers/knowledge.md`](https://github.com/etalii-adp/etalii.adp/blob/develop/definitions/designers/knowledge.md)) wherever the definition has them; 11.6 lists what differs. `src/tools/adp-users/knowledge-designer/0.0.1/disk/disk.ts` reads and writes it.

### 11.1 The document

A YAML 1.2 document, in UTF-8 without a byte order mark, with LF line endings, ending in one newline, as every `.adp`. Its keys, in the order they are written:

| Key | Holds | Written |
| --- | --- | --- |
| `id` | The table's id: a ShortGuid, 25 characters of `0-9a-z` | Always |
| `name` | The table's name, as the person gave it | Always |
| `kind` | `adp/knowledge-designer` with its version, as `adp/knowledge-designer@0.0.1` | Always |
| `icon` | An icon chosen in place of the icon of its tool type | When chosen |
| `color` | A color chosen for its icon in place of the color of its kind: `blue`, `green`, `red`, `yellow`, `purple`, `orange`, `teal` or `muted` | When chosen |
| `activeView` | The id of the view the table was last left in | When it is not the first view |
| `properties` | The properties, in the order of the columns (11.2) | Always: a table has its title property |
| `views` | The views, in the order of the tabs (11.3) | Always: a table has a view |
| `rows` | The rows, in their order (11.4) | When it has any |

Every line of the file is whole by itself: a key with its value, a key that starts a list, or one entry of a list between braces, with everything of that entry on its line. A text is written between double quotes, with a line end in it as `\n`. Lines of comment before the first key are kept when a program writes the file; a comment anywhere else is not.

```yaml
id: cj8pkwig2c0z648oyjl1ljawa
name: "Risks"
kind: adp/knowledge-designer@0.0.1
properties:
  - { id: name, name: "Name", type: text, title: true }
  - { id: severity, name: "Severity", type: selection, options: [{ id: high, name: "High", color: red }, { id: medium, name: "Medium", color: orange }, { id: low, name: "Low" }] }
  - { id: chance, name: "Chance in 5", type: number }
  - { id: threatens, name: "Threatens", type: relation, target: 6ya0hsyna514n8p8mr5y4ljwy }
  - { id: handled, name: "Handled", type: checkbox }
  - { id: seen, name: "Seen in", type: relation, target: project, limit: one }
views:
  - { id: all, name: "All risks" }
  - { id: open, name: "Open risks", columns: [{ property: chance, width: 96 }, { property: seen, visible: false }], sorts: [{ property: severity }, { property: chance, direction: descending }], filter: [{ property: handled, operator: is-not-checked }], groupBy: severity }
rows:
  - { id: no-tariff, cells: [{ property: name, text: "The regulator does not approve a tariff by the hour" }, { property: severity, option: high }, { property: chance, number: 2 }, { property: threatens, rows: [{ row: tariff }, { row: default }] }, { property: seen, rows: [{ row: dgzx32t3uemb8gyxi0q513wcg }] }] }
```

### 11.2 A property

One line of `properties`. Its keys, in the order they are written:

| Key | Holds | Written |
| --- | --- | --- |
| `id` | The property's id, by which cells and views name it | Always |
| `name` | Its name. Two properties of one table **MUST NOT** have one name, ignoring case | Always |
| `type` | `text`, `number`, `checkbox`, `date`, `dateTime`, `time`, `selection`, `multipleSelection`, `relation` or `rollup` | Always |
| `title` | `true` for the title property: exactly one property of a table, and its type is `text` | When `true` |
| `options` | For a selection and a multiple selection: its options in their order, each `{ id, name, color }` with `color` written when it is not `default` | When it has any |
| `target` | For a relation: what it names. The id of the item that holds the knowledge table whose rows it names; the id of the item of another document whose items it names; or `project` for the items of the project | When it is not this table |
| `limit` | For a relation: `one` where a cell holds one row or item | When `one` |
| `shows` | For a relation to rows: the id of the property of the table it names rows of that a row is shown and searched by, in place of its title (a rollup too). For a rollup: what it shows of each row it fetches | When chosen |
| `nameFrom` | For a rollup that shows the hierarchical name (`shows: "/"`): the id of the property each row in it is named by, of any type, a relation and a rollup too; the title where it is not written | When chosen |
| `parent` | For a relation to this table with `limit: one`: `true` where it says which row a row is under | When `true` |
| `backlinkName` | The name a relation has on the other table. Kept as written; nothing sets or reads it | As it was read |

A color is `default`, `orange`, `yellow`, `green`, `blue`, `purple`, `red` or `teal`. The definition's `gray`, `brown` and `pink` are read, kept as written and drawn as `default`.

A change of type keeps a relation's `target`, `limit` and `parent` and a selection's `options` until the property is deleted, as the definition says.

A file written while a link was a type of its own is read as it is: a property of type `link` reads as a relation to the document its `target` named, or to the items of the project (`target: project`) where it named none, holding one item unless its `limit` was `any`; a cell's `item` or `items` read as its `rows`. The first time such a table is opened where it can be changed, it is written in this form, and the rows and items it named by the keys Link knew them by are named by their ids.

### 11.3 A view

One line of `views`. Only `id` and `name` are always written; every other key only when it differs from its default.

| Key | Holds | Default |
| --- | --- | --- |
| `id`, `name` | The view's id and the name on its tab | |
| `columns` | The columns that differ from the default, in the order they show; the other properties follow in the order of `properties`. Each `{ property, visible, width, wrap, calculate }`: `width` a whole number of pixels, at least 32; `calculate` one of the definition's calculations | Every property visible, at the default width, not wrapped, without a calculation |
| `sorts` | The sorts, the first first, each `{ property, direction }` with `direction` written when `descending` | None |
| `filterMatch` | `any` where one condition of the view's own list is enough | `all` |
| `filter` | Conditions and groups. A condition is `{ property, operator, <key>: <value> }`, the value under the key a cell of that property would use; a group is `{ match: all \| any, conditions: [...] }`. Groups nest to three levels, counting the view's own list | None |
| `groupBy` | The id of the property the rows are grouped by | Not grouped |
| `hideEmptyGroups` | `true` where groups without rows are not shown | `false` |
| `freeze` | The id of the last property that stays in sight when the table scrolls sideways | None |
| `groupOrder`, `hiddenGroups`, `collapsed` | Lists of group keys: the order shown, the groups not shown, the groups folded. A key is an option's id, a related row's id, `true`, `false`, or `none` for rows without a value | Empty |

The operators of a type are the definition's ("Values"); `is-empty` and `is-not-empty` are of every type. A relation to items of another document or of the project sorts by the name of the item; one to rows by what each row is shown by.

### 11.4 A row

One line of `rows`: `{ id, cells: [...] }`, `cells` written when the row has a value. A cell is `{ property, <key>: <value> }`:

| Type of the property | Key | Value |
| --- | --- | --- |
| `text` | `text` | A text |
| `number` | `number` | A number, in its shortest form |
| `checkbox` | `checked` | `true`. A box that is not ticked has no cell |
| `date` | `date` | `"YYYY-MM-DD"` |
| `dateTime` | `dateTime` | ISO 8601 with its offset, as entered |
| `time` | `time` | `"HH:MM"` or `"HH:MM:SS"` |
| `selection` | `option` | The id of an option |
| `multipleSelection` | `options` | `[{ option: <id> }, ...]` |
| `relation` | `rows` | `[{ row: <id> }, ...]`: ids of the rows or items `target` names |

A value that no longer fits its property's type, as after a change of type that could not convert it, stays under its old key. A cell that names a property that is gone, an option that is gone or a row that is gone is kept as written.

### 11.5 Writing

- A writer writes a table in one form, the form of this section, as the writer of a folder's `.adp` does. A file in that form that is read and written again **MUST** be the same text, byte for byte, and a table that was not changed **MUST NOT** be written at all. A change then differs from the file before in the lines of what changed alone: a changed property, view or row is its line written anew in its place, an added one is one line added at its place in its list, a deleted one is its line taken out.
- A file that is read in another layout of YAML, as one written by hand, or with what a merge left in it, is written in this form at its next change.
- A key is written only when the tables above say so, in their order. A list key (`properties:`, `views:`, `rows:`) is written once.
- A program that makes a table writes what its tool starts one with, with a new id, the name the person gave it and its tool type.
- Renaming a table changes its `name` line, the name of its file and the `file` of its entry in the level. Giving it an icon changes its `icon` line, and giving its icon a color its `color` line. Moving it moves its file and its entry. Deleting it deletes both.

### 11.6 Where it differs from the definition

| The definition | This file | Why |
| --- | --- | --- |
| DED's envelope (`ded`, `designer`, a document id of 8 characters) | `id`, `name`, `kind`, `icon`, `color` of an `.adp` of the concept | The file is an element of a level of the concept |
| A mapping of several lines for every entry | One line an entry, in flow style | A union merge keeps a line whole |
| `target` is a link `$<document-id>@<file name>`; a related row is a link to the row | `target` is the id of the item that holds the table; a related row is the row's id | An item's id does not change when it is renamed or moved |
| Nine types | And `link`, with the cell key `item` | The concept's link to an item is kept |
| Ten colors | Eight: `gray`, `brown` and `pink` are kept and drawn as `default`, and `teal` is the concept's | No color the concept did not have |
| CRLF | LF | As every `.adp` (section 3) |
| An unticked checkbox may be `checked: false` | No cell | One line fewer to differ; read alike |
| Unknown keys are kept and reported | An unknown key is an error (11.8) | As every `.adp`: a program does not write a file it cannot read whole |
| `backlinkName` shows a column on the other table | Kept as written, not used | Not built yet |

### 11.7 Reading after a merge

A reader **MUST** read what a union merge of git can leave:

| Found | Read as |
| --- | --- |
| `properties`, `views` or `rows` more than once | One list each, in the order of the file |
| An entry under another list than its own | What it is by its keys: with `type` a property, with `cells` or with `id` alone a row, otherwise a view |
| The same line twice | One entry |
| Two different lines with one id in one list | An error (11.8) |

As for the settings of a folder, a merge cannot tell a line one person changed from the line as it was, where the other person added a line right beside it. Two people who each change the same row, property or view therefore leave it twice, which is the error a person repairs by taking one of the two lines out.

### 11.8 Errors

Each is an error as section 9 has it: in the error panel with what is wrong, the table disabled and not written by its tool, opened as text from its row there, and gone when the file is repaired. A table is never drawn from a file that could only partly be read.

| When | Message |
| --- | --- |
| The file is empty or is not YAML | `<path> cannot be read. It is empty.`, or `It is not YAML:` with what the reader of YAML says |
| A key the form does not know, a key of the document twice, an entry that is none of the forms, or a value its key does not take | `<path> cannot be read.` with what is wrong: the key by its name for a key of the document, and the line for what is wrong in an entry |
| Two different lines with one id in one list | `<path> cannot be read. The <property, view or row> "<id>" is there twice, on lines <a> and <b>; take one of them out.` |
| The file names a tool type that is not kept as an `.adp` of its own | `<path> cannot be read. It names the kind <kind>, which is not kept as an .adp of its own.` |
| The file's `id` is not the id of its entry in the level | `<level>/.adp enters <path> with the id <a>, and <path> gives it <b>.` |
| The entry's file is not there | `"<file>" is entered in <level>/.adp and its file, <path>, is not there.` |
| The file holds git's conflict markers, or git lists it as unmerged | As for every file |

What the definition calls findings of the content are no errors: a cell, a sort, a condition, a grouping or a freeze that names something that is gone, a value under another type's key, and a table without a title or without a view. The table opens without what is missing, and removes nothing by itself.

## 12. A web page: a folder with its `.adp`, `page.html` and `page.css`

### 12.1 The folder

A web page is a folder element of the tool type `adp/web-page` (section 4): its level enters it as `{ id, folder }`. The folder holds three files, and each says one thing:

| File | Holds | Read by |
| --- | --- | --- |
| `.adp` | What identifies the page, where its components come from, and a line for each section with what is known of it beside its HTML (12.2) | Every program that reads a level, and the page tool |
| `page.html` | What the page shows: its sections, as HTML (12.3) | A browser, and the page tool |
| `page.css` | How the page looks, as CSS (12.4) | A browser, through the `link` of `page.html`, and the page tool |

What a section shows **MUST** be in `page.html` and nowhere else, and how it looks in `page.css` and nowhere else. A file `page.ded` is no file of a web page: where a folder still holds one it is a file beside the page's own, and is text. `src/tools/adp-users/web-page/0.0.1/disk/disk.ts` makes the page of the three files and writes `page.html`, and `src/tools/adp-users/web-page/0.0.1/disk/html.ts` reads `page.html`.

### 12.2 `.adp`: the metadata of a page

The settings of a folder element (section 3), with three keys of this kind after the keys every folder has:

| Key | Holds | Written |
| --- | --- | --- |
| `from` | Where the page's components come from, in words, as `"Design system @ develop"` | When it says something |
| `components` | The names of the components that can be added to the page, as a list on the key's own line | When it has any |
| `sections` | What is known of each section beside its HTML, a line a section | When it has any |

One line of `sections` is one section. Its keys, in the order they are written:

| Key | Holds | Written |
| --- | --- | --- |
| `id` | The `id` of the section's element in `page.html`. It is how the line names its part of the HTML, and it stays when the part is moved | Always |
| `name` | What the section is called | Always |
| `type` | The kind of section: `nav`, `hero`, `cards`, `map`, `chart`, `form`, `table`, `footer`, `title` or `drop` | When it has one |
| `component` | The id of the item of the project the section is, where its component is one of the project's own | When it is one |
| `binding` | What its data comes from, in words | When it says something |
| `refresh` | How often its data is read again, in words | When it says something |
| `unbound` | `true` where the section needs a binding and has none | When `true` |

```yaml
id: 0zqjsr2fe75sn170ak47vidiq
name: "Home"
kind: adp/web-page@0.0.1
from: "Design system @ develop"
components: ["Header", "Card grid", "Map", "Chart", "Form", "Table", "Footer", "Live outage map"]
sections:
  - { id: header, name: "Header", type: nav, binding: "Static", refresh: "On load" }
  - { id: hero, name: "Hero", type: hero, binding: "Static", refresh: "On load" }
  - { id: cards, name: "Card grid", type: cards, binding: "Data analysis / Outage heatmap", refresh: "On load" }
  - { id: footer, name: "Footer", type: footer, binding: "Static", refresh: "On load" }
```

Rules:

- The order of the sections of a page is the order of their elements in `page.html`. The order of the lines of `sections` says nothing; a writer writes them in the order of the page.
- An `id` **MUST** be on one line of `sections`, and **MUST** be the `id` of one section of `page.html` (12.7).
- A section of `page.html` that no line names shows all the same (12.5).
- What a union merge of git leaves is read as for every list of an `.adp` (section 7): `sections` more than once is one list, the same line twice is one line, and two different lines with one `id` are an error.

### 12.3 `page.html`: what the page shows

HTML, in UTF-8. A reader reads any HTML a browser reads, with the rules of the HTML Standard for what is not well formed.

- **The sections of a page are the elements directly in `body`**, in their order, whichever element each is. `script`, `style`, `template`, `noscript`, `link`, `meta`, `base` and `title` directly in `body` are no sections. Text directly in `body`, outside every element, is no section and is not shown.
- **A section is named by the `id` of its element.** A section without an `id` cannot be named by a line of the `.adp`.
- **Two sections of one page MUST NOT have one `id`.**
- **What is in `head` is not read**, the `link` to `page.css` included: the style sheet of a page is the `page.css` of its folder.

A program that writes `page.html`, as the storage in the page does and as a program that makes a new page does, writes it in one form, so that a file in that form that is read and written again is the same bytes:

```html
<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Home</title>
<link rel="stylesheet" href="page.css">
</head>
<body>
<section id="header"><div class="b-nav"><b>Atlas Energy</b><span>Home</span><span>Outage map</span></div></section>
<section id="hero"><div class="b-hero"><h2>Is the power on in your street?</h2><p>Check live outages, follow repairs and see when power is expected back.</p></div></section>
</body>
</html>
```

- LF line endings, ending in one newline.
- `title` is the page's name when the file was written. Renaming a page of a real folder does not write `page.html`.
- Every section is its element, whole, on one line, so that git merges two people's sections line by line.

The program that serves a real folder writes no `page.html` of a page that is there (12.8).

### 12.4 `page.css`: how the page looks

CSS, in UTF-8. Every rule of it is of the page alone. The pages of the examples name their colors as the custom properties the page tool gives its sheet (`--page`, `--page-fg`, `--page-mut`, `--page-line`, `--page-soft`, `--page-brand`), each with the value of the light theme to fall back on, as `color: var(--page-brand, #1565c0)`: a browser that opens `page.html` shows the page in those values, and the page tool shows it in the theme of the IDE.

A new page is given the style sheet the components of the examples are drawn with, so that `page.css` is never empty.

### 12.5 What the page tool shows

The page tool shows a page as its sections, one under the other, on its sheet, at the width that was chosen. For each section:

- **Its element is built node by node** from `page.html`, from a closed list of elements and attributes. Nothing of `page.html` is handed to the browser as HTML.
- **It is in a tree of its own** (a shadow tree), with the page's style sheet: a rule of `page.css` reaches the sections of the page and nothing of the IDE, and no rule of the IDE reaches a section.
- **The frame around it is the tool's**: the mark of a section that is clicked, with its name, and the outline under the pointer.

What is shown of the HTML:

| Of `page.html` | Shown |
| --- | --- |
| Elements of text, of structure, of lists and of tables; `label`, `button`, `input`, `select`, `option` and `textarea`; `svg` with its shapes (`g`, `path`, `circle`, `rect`, `line`, `polyline`, `polygon`, `ellipse`, `text`, `tspan`) | As they are |
| `a` | As its text, without its `href`: a link is not followed |
| `form` | What is in it, without the form: nothing is sent |
| `img` | With a `src` that is a `data:` URL of a PNG, JPEG, GIF or WebP picture; otherwise as its `alt` |
| `script`, `style`, `iframe`, `frame`, `object`, `embed`, `template`, `noscript`, `link`, `meta`, `base`, `audio`, `video`, `canvas`, `math`, and in `svg`: `use`, `image`, `foreignObject`, `a`, `script`, `style` | Not at all, with what is in them |
| Any other element | What is in it, without the element |
| The attributes `class`, `id`, `title`, `lang`, `dir`, `role`, `aria-*`, `colspan`, `rowspan`, `scope`, `for`, `type`, `value`, `placeholder`, `checked`, `selected`, `disabled`, `alt`, `width`, `height`, and of `svg` the attributes of geometry and of paint | As they are, without a value that holds `url(` |
| `style` | The declarations of a closed list of properties (size, margin, padding, how a box is laid out, text and color) whose value names nothing to load |
| Any other attribute: `href`, `src`, `srcset`, `action`, every `on…`, `name`, and the rest | Not at all |

What is taken of the CSS:

| Of `page.css` | Taken |
| --- | --- |
| A rule for elements, classes and ids, also inside `@media`, `@supports` and `@layer`; `@keyframes` | As it is |
| A rule for `:root`, `html` or `body` | Its custom properties and what text inherits (font, color, line height, letter spacing, alignment), given to the box of each section |
| `@import`, `@font-face`, `@namespace` | Not at all: nothing is loaded |
| A declaration whose value holds `url(`, `image-set(`, `image(`, `src(`, `element(` or `cross-fade(` | Not at all |
| A rule whose selector names `:host` | Not at all |

A program **MUST NOT** run a script of a page, send a form of it, follow a link of it, or load anything it names, from the network or from the computer. The box of a section is the containing block of everything in it and clips it, so that nothing of a page covers anything of the IDE.

A selector that names two sections at once, as `section + section`, matches nothing: each section is in a tree of its own.

Of a section that a line of `sections` names, the Properties show its name, where its component is from (the item `component` names, or else `from`), its place among the sections, its binding and its refresh. Where `component` names an item that is not in the project, they say that the component is not found. Of a section no line names, they show its `id`, or else its element as `<section>`, as its name, and its place.

### 12.6 One page, wherever its files are

The page tool is handed one document, whoever holds the files:

| Member | From |
| --- | --- |
| `sections`, each with `id`, `html` (its element as `page.html` has it), and `name`, `type`, `component`, `binding`, `refresh`, `unbound` | `page.html` for the first two, the line of `sections` with that `id` for the rest |
| `components`, `from` | The `.adp` |
| `css` | `page.css` |

The storage in the page holds that document and writes the three files from it. The program that serves a real folder reads the three files into it. A page of the examples is the same three files in both.

### 12.7 Errors

Each is an error as section 9 has it: in the error panel with what is wrong, no page drawn from a part of it, the file opened as text from its row there, and gone when the file is repaired.

| When | Message |
| --- | --- |
| `page.html` or `page.css` is not there | `"<name>" is a web page and its file, <path>, is not there.` |
| `page.html` or `page.css` is empty: no bytes, or white space alone | `<path> cannot be read. It is empty.` |
| `page.html` or `page.css` is no text, or is larger than what is opened | As for every file |
| `page.html` ends inside a tag, a comment or a section that is not closed | `<path> cannot be read. It ends inside <what> that starts on line <n>.` |
| Two sections of `page.html` have one `id` | `<path> cannot be read. The id "<id>" is on two sections, on lines <a> and <b>.` |
| A line of `sections` names an `id` no section of `page.html` has | `<folder>/.adp names the section "<id>", which <folder>/page.html does not hold.` |
| The `.adp` holds a key the form does not know, or two different lines of `sections` with one `id` | As for every `.adp` |
| A file holds git's conflict markers, or git lists it as unmerged | As for every file |

### 12.8 A real folder: a page is shown, and not changed

What the program that serves a real folder does with a page:

- The page tool writes none of the three files: the storage answers the document of a web page as one that is not written, with the reason "A web page is shown here, and not changed.", and refuses a write of it with that reason.
- The Toolbox offers nothing for it, and the Properties of a section show its values without a way to change them.
- Renaming, moving and deleting a page and giving it an icon or its icon a color are commands of the hierarchy, as for every folder element: they write the `.adp` of the page and of its level, and keep the lines of `from`, `components` and `sections` as they are.
- A new page is written in this form: its `.adp`, a `page.html` with no section, and its `page.css`.
- `page.html` and `page.css` are files of the folder: they show in the File System view, and each opens as its text.

## 13. A Scribbles document: a drawing that is an `.adp` of its own

A Scribbles document is one file, `<name>.adp`, as a knowledge table is (section 11): it holds what identifies the document and every object on its surface, each on a line of its own. This section is as [spec 100](https://github.com/etalii-adp/etalii.adp/tree/develop/specs/100-hosted-scribbles/) has it in its contract, [scribbles-file.md](https://github.com/etalii-adp/etalii.adp/blob/develop/specs/100-hosted-scribbles/contracts/scribbles-file.md). `src/tools/adp-users/knowledge-scribbles/0.0.1/disk/disk.ts` reads and writes it, with the values a key takes in `src/tools/adp-users/knowledge-scribbles/0.0.1/disk/values.ts`.

### 13.1 The file, and how a level names it

- A Scribbles document is one file, `<name>.adp`, in the folder of its level, beside the other documents. `<name>` is made of the document's name as every file name of an element is (section 4), and **MUST NOT** be empty: a file named `.adp` is the settings of a folder.
- The `.adp` of the level enters the document as one line of `children` with its id and its file and nothing else, as it enters a knowledge table (section 11):

```yaml
children:
  - { id: 5v0e2a6k1m9q3s7u4w8y0b2d4, file: platform-sketch.adp }
```

- The document's name, tool type, icon and the color of its icon are in its own file. The `id` of the file **MUST** be the `id` of the entry.
- A file `<name>.adp` in the folder of a level that no entry names, that reads as a Scribbles document, and whose tool type the level takes is an element of the level, after the entered ones.
- The root folder's `.gitattributes` **MUST** hold the line `*.adp text eol=lf merge=union`, as for every document that is an `.adp` of its own.
- Which reader reads a document that is an `.adp` of its own is said by the `kind` its file names. A file whose `kind` is not one that is kept that way is the error of 13.8.

### 13.2 The document

A YAML 1.2 document, in UTF-8 without a byte order mark, with LF line endings, ending in one newline, as every `.adp`. Its keys, in the order they are written:

| Key | Holds | Written |
| --- | --- | --- |
| `id` | The document's id: a ShortGuid, 25 characters of `0-9a-z` | Always |
| `name` | The document's name, as the person gave it | Always |
| `kind` | `adp/knowledge-scribbles` with its version, as `adp/knowledge-scribbles@0.0.1` | Always |
| `icon` | An icon chosen in place of the icon of its tool type | When chosen |
| `color` | A color chosen for its icon in place of the color of its tool type | When chosen |
| `objects` | The objects on the surface (13.3 to 13.7), each one line | When it has any |

Every line of the file is whole by itself: a key with its value, the key `objects:`, or one object between braces, with everything of that object on its line. A text is written between double quotes, with a line end in it as `\n`. Lines of comment before the first key are kept when a program writes the file; a comment anywhere else is not.

```yaml
id: 5v0e2a6k1m9q3s7u4w8y0b2d4
name: "Platform sketch"
kind: adp/knowledge-scribbles@0.0.1
objects:
  - { id: acxvg8d3qn00uf70ss1duibmi, type: shape, order: 1, x: 80, y: 60, width: 160, height: 80, primitive: basic/rounded-rectangle, fill: blue, text: "Ingest" }
  - { id: 96ydyusa5ymash15424puway8, type: shape, order: 2, x: 360, y: 52, width: 96, height: 112, primitive: flowchart/database, size: 3, dash: dashed, color: teal }
  - { id: 84aux4pd9vaecw9vxprukl8cp, type: line, order: 3, route: rounded, from: { object: acxvg8d3qn00uf70ss1duibmi, anchor: right, x: 240, y: 100 }, to: { object: 96ydyusa5ymash15424puway8, anchor: left, x: 360, y: 108 }, begin: dot, end: arrow, color: green }
  - { id: dhbul6639t5d91dxxzmrpzkcn, type: stroke, order: 4, x: 92, y: 150, width: 131.5, height: 9.2, pen: marker, color: yellow, points: [0, 4.1, 22.5, 0, 61, 9.2, 98.4, 2, 131.5, 5.5] }
  - { id: 2s18v9bzgmfyevdziqhd16p7k, type: text, order: 5, x: 300, y: 190, text: "every 15 minutes", font: hand, textSize: 20 }
```

### 13.3 What every object has

One line of `objects`. Its keys, in the order they are written; the keys of its type (13.4 to 13.7) follow them.

| Key | Holds | Written |
| --- | --- | --- |
| `id` | The object's id: a ShortGuid, 25 characters of `0-9a-z`, its own within the document. The ten characters of `0-9a-z` that drawings gave their objects before are read, and kept, as they are | Always |
| `type` | `stroke`, `shape`, `line` or `text` | Always |
| `order` | A whole number, which may be negative. An object with a higher one lies over an object with a lower one; of two with the same number the one whose id sorts later lies over the other | Always |
| `x`, `y` | The top left corner of its box before turning, in the units of the drawing | For a stroke, a shape and a text |
| `width`, `height` | The size of its box, each 0 or more | For a stroke, a shape and a memo |
| `rotation` | How far it is turned about the middle of its box, in degrees clockwise, more than -180 and at most 180 | When it is not 0, for a stroke, a shape and a text |

- One unit of the drawing is one pixel at a zoom of 100%. A place, a size, a point and a rotation **MUST** be written with at most one decimal, in their shortest form: `12`, `12.5`, `-3`, never `12.0` or `1e2`.
- The order of the lines in the file says nothing: a reader **MUST** take which object lies over which from `order` and `id` alone.
- A **color** is one of `ink`, `grey`, `red`, `orange`, `yellow`, `lime`, `green`, `teal`, `blue`, `purple`, `pink` and `brown`, or a value `"#rrggbb"` in lower case between double quotes. `ink` is the color of text in the theme that shows. Where a key holds a fill it **MAY** also be `none`.
- A **stroke type** (`dash`) is `solid`, `dashed`, `dotted` or `dash-dot`.
- A **size** (`size`) is the width of a line in the units of the drawing: a number of at least 0.5 and at most 64.

### 13.4 A stroke

| Key | Holds | Default, not written |
| --- | --- | --- |
| `pen` | `pen`, `pencil`, `brush`, `marker` or `highlighter` | `pen` |
| `dash` | A stroke type | `solid` |
| `size` | A size | `2` |
| `color` | A color | `ink` |
| `points` | The places the pen was at, in the order they were drawn: a list of numbers `[x, y, x, y, …]`, counted from the top left corner of the box, each at least 0 and at most the box's width or height. An even count of at least two numbers | Always written |
| `widths` | For a brush: the width at each point as a part of `size`, a list of as many numbers as there are points, each at least 0.2 and at most 2 | A brush without it is drawn at `size` throughout; **MUST NOT** be written for another pen |

- `points` and `widths` are the streams of a stroke. A stream **MUST** be a list of numbers in flow style on the object's line and nothing else.
- A stroke of one point is a dot; its box has no width and no height.
- The box of a stroke is the smallest that holds its points.

### 13.5 A shape

| Key | Holds | Default, not written |
| --- | --- | --- |
| `primitive` | The primitive it is made of, as `<group>/<id>` (`basic/rounded-rectangle`) | Always written |
| `fill` | A color, or `none` | `none` |
| `size` | The width of its line | `2` |
| `dash` | The stroke type of its line | `solid` |
| `color` | The color of its line | `ink` |
| The keys of a text of its own (13.7.1) | The text typed into it | No text |

- A primitive that the reader does not know is the error of 13.8. What a primitive is, is not in the file: its forms and its anchor points are the tool's ([data-model.md](https://github.com/etalii-adp/etalii.adp/blob/develop/specs/100-hosted-scribbles/data-model.md)).

### 13.6 A connection line

A line has no box: it is where its ends are.

| Key | Holds | Default, not written |
| --- | --- | --- |
| `route` | `straight`, `curve`, `angled` or `rounded` | `straight` |
| `from`, `to` | Its two ends. An end that is attached is `{ object: <id of a shape>, anchor: <id of an anchor point of its primitive>, x, y }`; an end that is loose is `{ x, y }` | Always written |
| `begin`, `end` | What is drawn at `from` and at `to`: `none`, `arrow`, `open-arrow`, `triangle`, `dot`, `diamond` or `bar` | `none` |
| `bend` | For a curve whose handle was moved: `[x, y]`, the place of the handle counted from the middle between the two ends | A curve without it leaves each end in the direction of its anchor |
| `size` | Its thickness | `2` |
| `dash` | Its stroke type | `solid` |
| `color` | Its color | `ink` |
| The keys of a text of its own (13.7.1) | The text typed onto it, drawn at the middle of its route | No text |

- The place of an attached end is worked out from its shape and its anchor point wherever the line is drawn. Its `x` and `y` are where the end was when the line was last written; a writer **MUST NOT** write a line anew because a shape it is attached to was moved, turned or scaled.
- An end that names an object that is not in the document, an object that is not a shape, or an anchor point its primitive does not have is read as loose at its `x` and `y`. It is no error, and the line is written with a loose end at its next change.
- A line **MUST NOT** be attached to itself or to another line.

### 13.7 A text

| Key | Holds | Default, not written |
| --- | --- | --- |
| `form` | `label`, which grows with what it says and has no `width` and `height`, or `memo`, which wraps what it says inside its box | `label` |
| `fill` | For a memo: the color of its background, or `none` | `none`; **MUST NOT** be written for a label |
| The keys of 13.7.1 | What it says and how | `text` is always written |

#### 13.7.1 The keys of a text, also of a shape's and a line's own

| Key | Holds | Default, not written |
| --- | --- | --- |
| `text` | What it says, between double quotes, with a line end as `\n`. Never empty: an object without a text has no `text` | |
| `font` | `sans`, `serif`, `mono`, `hand` or `rounded` | `sans` |
| `textSize` | The height of its letters in the units of the drawing: a number of at least 4 and at most 256 | `16` |
| `weight` | `light`, `normal`, `semibold` or `bold` | `normal` |
| `italic` | `true` | Not italic |
| `align` | `left`, `centre` or `right` | `left` for a label and a memo, `centre` for a shape's and a line's own |
| `textColor` | For a shape's and a line's own text: its color | `ink` |
| `color` | For a label and a memo: the color of the text | `ink` |

- For a shape and a line `font`, `textSize`, `weight`, `italic`, `align` and `textColor` **MUST NOT** be written without `text`.
- A font names a kind of letters and no font file: a text is drawn with a font of that kind that the system it is read on has. So a text may be a little wider or narrower where it is read than where it was written.
- The box of a label is as large as what it says where it is drawn: its `x` and `y` are the top left corner of that box before turning, and a label with a `rotation` is turned about the middle of it. A reader **MUST NOT** write a label because it measures otherwise than where it was written.
- A writer that changes what a memo says, how it is written or how wide its box is writes a `height` that holds what it says where it is written: the box is made higher when its text needs more, and is not made lower when its text needs less. A reader draws a memo whose text is higher than its `height` with all of its text, and **MUST NOT** write the memo for that.
- The text of a shape is wrapped in the part of its box its primitive has for a text; the text of a line lies at the middle of its route. Neither has a place or a size of its own, and `textSize` stays what it is when the object is scaled.

### 13.8 Reading

- A reader **MUST** read the file whole or not at all: a document **MUST NOT** be drawn from a file of which a part could not be read.
- Each of these is the error "a document that is an `.adp` of its own that cannot be read" of section 9. It disables the file: its tool does not open it and nothing writes it, and it is repaired as text. The message names the line and what is wrong with it:
  - a file that is not YAML, or whose first keys are not those of 13.2;
  - a key no table of this section names, at the top or in an object;
  - an object without an `id`, a `type` or an `order`, or with a `type` that is not one of the four;
  - a key that an object of its type does not have, as `points` of a shape;
  - a value that is not what its key holds: a pen, a stroke type, a route, an end, a font, a weight or a color that is not of its list, a number where a text belongs, a size outside its range;
  - a stream that is not a list of numbers, that has an odd count, or `widths` with another count than there are points;
  - a shape whose primitive the reader does not know;
  - a `kind` whose version is newer than the reader's.
- What a merge with git can leave, and how it is read:
  - **The same line twice**, as when both sides made the same change: read as one object. The file is written with one at its next change.
  - **Two different lines with one `id`**, as when two people moved the same shape: an error that names the object by its id and both lines. A person repairs it by taking one line out.
  - **Two objects with the same `order`**: no error; the id decides (13.3).
  - **The key `objects:` twice**: read as one list.
  - **A line attached to a shape that the other side deleted**: the end is loose (13.6).
- A file in another layout of YAML that holds what this section says, as one written by hand in block style, **MUST** be read, and is written in the form of 13.9 at its next change.

### 13.9 Writing

- A writer writes a document in one form, the form of this section. A file in that form that is read and written again **MUST** be the same text, byte for byte, and a document that was not changed **MUST NOT** be written at all.
- A change differs from the file before in the lines of what changed alone: a changed object is its line written anew in its place, an added object is one line added after the last, a deleted object is its line taken out.
- A key is written only when the tables above say so, in their order: `id`, `type`, `order`, the box, `rotation`, then the keys of the type in the order of its table, with the streams last on a stroke's line.
- In flow style a mapping is `{ key: value, key: value }` and a list `[a, b, c]`, with one space after each comma and inside the braces, and none inside the brackets, as every `.adp` of the concept is written.
- What a person sets for themselves alone **MUST NOT** be written: the zoom and the place the surface was left at, what is selected, and what is chosen for the next object.
- A program that makes a Scribbles document writes the identity lines and no `objects`.
- Renaming a document changes its `name` line, the name of its file and the `file` of its entry in the level. Giving it an icon or a color changes that line. Moving it moves its file and its entry. Deleting it deletes both.

### 13.10 What the tool draws

The file holds every type of object, and the tool of Scribbles draws every type: strokes, shapes, connection lines and texts. A shape names its primitive, and the tool has the primitives it was built with: a document with a shape of a primitive the tool does not have is read by the form and not drawn in part. It is the error "a file its tool cannot read" of section 9, with the message `<path> cannot be read by its tool. It is not what its tool reads: the object "<id>" is a shape of the primitive "<primitive>", which Scribbles does not have.` The file opens as text.

The `fill` of a memo that is a color of the palette is drawn as a tint of that color on the surface, so that what the memo says is read on it in both themes; a `fill` that is a value is drawn as that value.

## 14. A data folder: the project of an administration portal

The folder in which an administration portal keeps the data of all users ([specs/101-hosted-admin-portal](https://github.com/etalii-adp/etalii.adp/blob/develop/specs/101-hosted-admin-portal/hosted-admin-portal.spec.md)). It is a project as sections 1 to 9 have it, with a root of its own tool type and elements of four more tool types, which no other project holds (`kinds.md`, "The administration portal"). What this section does not say is as those sections say it. Nothing that authenticates is in a data folder: what is kept of a password, a sign-in, a token and a key are in the system's own folders, in no repository.

### 14.1 The folder

```text
<data folder>/                      a git repository of its own
├── .adp                            kind adp/admin-portal@0.0.1
├── .gitignore
├── .gitattributes
├── users/
│   ├── .adp                        kind adp/admin-users@0.0.1
│   └── priya-nair/                 a user
│       ├── .adp                    kind adp/admin-user@0.0.1: the account and the settings
│       └── default/                a workspace
│           ├── .adp                kind adp/admin-workspace@0.0.1
│           ├── atlas-platform.adp  kind adp/admin-repository@0.0.1
│           └── atlas-platform/     the clone; ignored by the data folder's git
└── former/                         users that were deleted with their data kept; there once one was
    └── .adp                        kind adp/admin-users@0.0.1, name "Without a user"
```

The root folder **MUST** hold an `.adp` whose tool type is `adp/admin-portal@0.0.1`. A folder whose root `.adp` is of another tool type is no data folder.

### 14.2 `.gitignore` and `.gitattributes`

`.gitattributes` **MUST** hold `*.adp text eol=lf merge=union`.

`.gitignore` **MUST** hold these lines:

```text
.user.adp
preview.cache
/users/*/*/*/
/former/*/*/*/
```

The last two name every folder in a workspace. The data folder's git **MUST NOT** track a file below such a folder, and a program **MUST NOT** add one, as a file or as a submodule.

### 14.3 A user's `.adp`

The keys of a level's `.adp` (`id`, `name`, `kind`, `icon`, `color`, `view`, `showAllFiles`, `children`), and after `kind` and what is chosen of `icon` and `color` two keys of its own, each one line in flow style:

```yaml
id: 0a1b2c3d4e5f6a7b8c9d0e1f2
name: "Priya Nair"
kind: adp/admin-user@0.0.1
account: { email: "priya.nair@example.org", state: active, created: "2026-11-30T16:05:00Z" }
settings: { theme: dark, updateMethod: merge }
children:
  - { id: 0c5f1d3e8a9b47d2a6e0f1b2c, folder: default }
```

| Key | Holds |
| --- | --- |
| `account.email` | What the user signs in with. **MUST** be an email address, and **MUST** differ from that of every other user under `users/`, whatever its case |
| `account.state` | `active` or `locked` |
| `account.created` | When the account was made, as a time in UTC |
| `settings` | The user's settings that belong to no project, by the names the Identity service has for them; written when one is set |

The `id` is the account's id. The file **MUST NOT** hold a password, anything made of one, a sign-in, a token or a key; a key the schema does not know is an error, as in every `.adp`.

A user's folder is named as `rules.ts` makes a name of the user's name (`slug`), with a number after it where the name is taken. It keeps its name when the user's name changes.

### 14.4 A workspace's `.adp`

The keys of a level's `.adp` and no other. Its children are its repositories:

```yaml
id: 0c5f1d3e8a9b47d2a6e0f1b2c
name: "Default"
kind: adp/admin-workspace@0.0.1
children:
  - { id: cj8pkwig2c0z648oyjl1ljawa, file: atlas-platform.adp }
```

### 14.5 A repository's file

A document that is an `.adp` of its own (section 11): the keys that identify it, and then:

```yaml
id: cj8pkwig2c0z648oyjl1ljawa
name: "atlas-platform"
kind: adp/admin-repository@0.0.1
folder: atlas-platform
added: "2026-12-01T09:12:00Z"
```

| Key | Holds |
| --- | --- |
| `folder` | The name of the clone's folder, in the workspace's folder. A name, never a path |
| `outside` | In place of `folder`: the whole path of a clone that is outside the data folder |
| `added` | When it was added, as a time in UTC |

Exactly one of `folder` and `outside` **MUST** be there. The file **MUST NOT** hold an address of a remote: what git says of the repository is asked of git.

### 14.6 What is on disk and not in a file

- A folder in a workspace that holds a `.git` and that no repository file names is a repository all the same. A program enters it, with a file of its own, the next time it writes in that workspace for any change, and **MUST NOT** write only to enter it.
- A repository file whose folder is gone is an error that names it (14.7).
- A folder under `users/` without an `.adp` is no user. It shows in the File System view and nowhere else.

### 14.7 Errors

Each is a row of the Problems that names the file, and the element cannot be changed with its tool until it is right, as for every `.adp`.

| What is wrong | What is said |
| --- | --- |
| A user's `.adp` without `account`, or with an `account` that lacks a key | "The account of this user is not complete: …" |
| Two users with one email | "Two users have the email …: … and …" Neither signs in until one is changed |
| A state that is neither `active` nor `locked` | "… is no state of an account." |
| A repository file with both or neither of `folder` and `outside` | "A repository is in a folder of its workspace, or outside the data folder." |
| A repository file whose folder is gone | "The folder … of this repository is gone." |
| A user under `users/` whose id no account has | A warning: "… cannot sign in until a password is set." |

### 14.8 Merging

Every list entry is one line and `account` and `settings` are one line each, so git's union merge reads as section 7 says. Two `account` lines or two `settings` lines that differ are an error that names both.

## 15. A Markdown document: a file that is its text

A Markdown document (`adp/document-markdown`) is one file ending in `.md`, an element of its level. The file holds Markdown and nothing else: no id, no name, no tool type and no front matter of Plicea's. What the element is, its id, its name and its tool type, is its entry in the `children` of its level's `.adp` (section 4), as for every element that is one file:

```yaml
children:
  - { id: arch0000000000000000000001, file: architecture-overview.md, name: "Architecture overview", kind: adp/document-markdown@0.0.1 }
```

A `.md` file of a level that no entry names, such as a `README.md` that was copied in, is a Markdown document all the same: it shows under an id made from its path, and its file is not changed for that.

The tool reads the file as it is: CommonMark with GitHub's tables, task lists, strikethrough and footnotes, and a front matter between `---` lines at the top. It shows the document as rich text, block by block, and the file as its text. A change made in the rich text changes the lines of the block it was made in and no other: what was not touched, the front matter, HTML, a footnote, a line end of either kind and the line end at the end of the file, are kept byte for byte. A block that the rich text cannot write back as it is, as HTML or a footnote, is shown and is changed in the text.

On the canvas of its level a Markdown document shows as a card, or as a note whose text is the file (section 5): which of the two is a choice of its context menu, kept in the level's `.adp` for everyone.

A new Markdown document starts as a heading of its name and a paragraph to type over. The document the New Project wizard writes, which says what it was told, is a Markdown document.

## 16. An HTML document: a file that is its text

An HTML document (`adp/document-html`) is one file ending in `.html` or `.htm`, an element of its level, which holds HTML and nothing else of Plicea's. Its id, its name and its tool type are its entry in the `children` of its level's `.adp` (section 4), as for a Markdown document (section 15); a `.html` file of a level that no entry names is an HTML document all the same. A web page of the project (section 12) is not an HTML document: its `page.html` is the web page's.

The tool reads the file as a browser does, and shows its body as it looks, with the document's own `<style>` and nothing that runs or loads: no script, no handler, no frame, no form that sends, no style sheet or picture from the network. A picture shows where it is in the document (a `data:` address) or a PNG, JPEG, GIF or WebP file of the project, by its path from the document's folder; any other is its words. A paragraph, a heading, a list, a quote or a block of code that holds only text and its marks is typed in where it shows, and a change of it changes that element and nothing else of the file: its start and end tags, the head, the scripts and every element it leaves out are kept byte for byte. Everything else, as a table or a form, shows as it looks and is changed in the text. The document is looked at in the widths of a web page: Desktop, Tablet and Phone.

A new HTML document starts as a page with its name as its title and its heading, and a paragraph to type over.

A Markdown document and an HTML document are shared by Collaborate as the other documents are (spec 102), alone or with the area or group they are in. While it is shared, the document is its blocks, each with an id that is made when it is shared and never written in the file, and whatever a participant changes reaches the others as the blocks it changed, each with the text it was changed from. Where the host holds a block otherwise by then, because another changed it at the same time, both changes are kept, and where they meet at one place what reached the host first comes first. A participant's Undo takes back their own change and keeps what others changed beside it. The host's file is written as for any change of the host's own.

## 17. A cascading dependency graph: a graph that is an `.adp` of its own

A cascading dependency graph (`adp/knowledge-cascading-dependency-graph`) is a document that is an `.adp` of its own (section 11): the keys that identify it, and then its elements and its dependencies, each entry one line:

```yaml
id: c4sc4d1ng0000000000000001
name: "Service chain"
kind: adp/knowledge-cascading-dependency-graph@0.0.1
elements:
  - { id: power, name: "Power supply", x: 0, y: 0, knockout: 25, critical: true }
  - { id: datacentre, name: "Data center", x: 260, y: 100, knockout: 25, warning: 75 }
dependencies:
  - { id: d1, from: power, to: datacentre, route: curve }
```

| Key | Holds |
| --- | --- |
| `id` of an element or a dependency | Letters, digits, `-` and `_`, at most 60 |
| `name` | What the element is called |
| `x`, `y` | Where its box is on the canvas |
| `knockout` | The knockout threshold, a whole percentage from 0 to 100: the share of its inputs that must stay healthy (not red), lower holding out longer; 25 when it is left out |
| `warning` | The warning threshold, a whole percentage from 0 to 100, above the knockout threshold; no warning threshold when it is left out |
| `critical` | `true` when the element is critical; not critical when it is left out |
| `from`, `to` | A dependency: `to` depends on `from`, which is one of its inputs |
| `route` | How a dependency's line is drawn, one of the routes of a Scribbles connection line: `curve`, `angled` or `rounded`; straight when it is left out |

The file is read with a grammar of its own, an LALR(1) grammar of Lark: a line is a key with its value, a key that a list follows, or `- { ... }`, an entry of that list. A line the grammar does not take, a key that is not one of the above, a value out of its range or a key written twice is an error that names its line, and the file opens as text until it is right. A dependency that names an element that is not there, an element with itself as input, a dependency written twice, two elements with one id and a warning threshold at or below the knockout threshold are warnings in the Problems.

The state of each element is worked out from the file and never written: a critical element is red; an element is red when at least one of its inputs is red and the share of its inputs that are still healthy (not red) is at most its knockout threshold; it is yellow when it is not red, has a warning threshold, at least one of its inputs is red and that share is at most the warning threshold; it is green otherwise. Where dependencies go round in a circle, an element of the circle turns red only through a red input from outside it: the states are worked out by turning red, round after round, every element whose inputs make it red, until none turns.

## 18. A requirement document: a Markdown file with its registration beside it

A document of the Hierarchical requirement designer (`adp/requirements-hierarchical-designer@0.0.1`) is the two files the designer `etalii/hierarchical-requirement` of ADP keeps, in the form its definition gives ([`definitions/designers/hierarchical-requirement.md`](https://github.com/etalii-adp/etalii.adp/blob/develop/definitions/designers/hierarchical-requirement.md)), so the same files open in every host that has the designer. `src/tools/adp-users/requirements-hierarchical-designer/0.0.1/format/` reads and writes them.

| File | Holds |
| --- | --- |
| `<name>.md` | The document: a Markdown file whose first line is `<!-- ded: 0.2 designer: etalii/hierarchical-requirement -->` and whose second, `<!-- last: ITEM-nnnn REQ-nnnn -->`, holds the last number given of each tool type. Under `## Requirements` every bullet is an item (`ITEM-0001`) or a requirement (`REQ-0001`), nested by its indent, with its tags (`#name`), and for a requirement its category (`category:name`) and state (`state:name`), at the end of its first line and its description on the lines under it. Under `## Assessments` every bullet is a question, remark, warning or idea about one entry. |
| `<name>.adp` | The registration: its first line is `etalii/hierarchical-requirement` alone, and under it the blocks `tags`, `categories` and `states` (a color for each name), `collapsed`, `filters` and `widths` hold how the document is shown. It is written with the first change of what it holds, and a document without one is shown with what the designer starts from. |

The level names the Markdown file as its element (`file: web-shop.md`). The registration is no element and no document of its own: an `.adp` whose first line is a designer's name alone is a file beside the elements, which the listing of a folder shows as a file and never reads as the settings of a level or as a knowledge table (`isRegistration` in `src/core/storage/rules.ts`).

Every change the designer, an agent or a collaboration makes is one edit of the lines it concerns: every other line of the file stays as it was, with its line endings. A number is given by the designer, never changed and never used again; a bullet written with `ITEM-NEW` or `REQ-NEW` is numbered with the next change.

Plicea keeps one thing in the document that the definition does not name: where an entry is linked with an item of another document, the id they share is kept on a third comment line, `<!-- links: REQ-0003=<id> -->`, which other hosts read as a line of the text above the lists and leave as it is.

A document of the tool this one replaced, `adp/knowledge-requirements@0.0.1`, a JSON file of goals and requirements, is still read: it is shown as the items and requirements it holds, and written in this form with its first change.

## 19. A document whose file is YAML

A tool whose document is plain data, as the nodes and flows of a Sankey diagram, keeps it in a file of YAML 1.2 (`src/core/disk/yaml-document.ts`). These rules say how such a file is named and written, for every tool that comes:

- The file is YAML, unless something else was decided for the tool type.
- Its ending is `.adp`, unless the tool type has an ending of its own. The file is then a document that is an `.adp` of its own (section 11): the keys that identify it come first, then the document's own.
- A file that says something about another file has that file's name and the ending `.adp`: what is marked in `policy.pdf` is in `policy.adp`.
- A file about a folder that is about one thing of it says that thing before the ending: `<name>.structure.adp`.
- A key of the document is a line. A list has each of its entries on a line of its own, between braces, so that two people who each add one merge without a conflict. An entry that is a list with a list of lists in it, as the section of a form with its settings, has each of those on a line of its own too. A list that is in the file twice, as a merge can leave it, is read as one.

```yaml
id: 44y9ifknh0entujdu0az09346
name: "Platform budget"
kind: adp/process-sankey@0.0.1
sankey: 1
nodes:
  - { id: 5wnllhsalcjrv9qjy8ctll02a, name: Grants, color: green }
flows: []
```

| Tool type | Its file | What was read before, and still is |
| --- | --- | --- |
| Sankey diagram | `<name>.adp` | `<name>.skv`, JSON |
| Scene story | `<name>.adp`, beside the scene it names | |
| Organization structure | `<name>.adp` | `<name>.org.json`, JSON |
| PDF document | `<name>.adp`, beside its PDF file | `<name>.pdf.json`, JSON |
| .NET C# project structure | `<name>.structure.adp` | `<name>.netstructure`, JSON |
| Node.js project structure, Rust project structure | `<name>.structure.adp`, whose `kind` says which of the three it is | |
| Timeline | `<name>.tml` | The same file with JSON in it |
| Dependency graph | `<name>.dgr` | The same file with JSON in it |
| Causal loop diagram | `<name>.cld` | The same file with JSON in it |
| Tension graph | `<name>.adp` | `<name>.tg`, which holds the document alone |
| Calendar | `<name>.xcl` | |
| Values compass | `<name>.adp` | |
| Path dependency graph | `<name>.adp` | |
| Socio-technical configuration | `<name>.adp` | |
| Gartner technology radar | `<name>.radar` | `<name>.radar.yaml`, with JSON in it |
| Gartner hype cycle graph | `<name>.ghg` | The same file with JSON in it |
| Graph view | `<name>.gview` | The same file with JSON in it |
| Knowledge graph | `graph.adp` in its folder, whose own `.adp` says what it is | `graph.yaml` in its folder, with JSON in it |
| Data source, Environment, Data store, Message channel, Platform service | `<name>.source.yaml`, `.env.yaml`, `.store.yaml`, `.channel.yaml` and `.service.yaml` | The same file with JSON in it |
| REST API client, WebSocket client, gRPC client, TCP client, UDP client | `<name>.adp` | |
| SNMP devices | `<name>.adp` | |
| Test suite | `suite.yaml` in its folder, whose own `.adp` says what it is | The same file with JSON in it |

A file with an older ending keeps its name, and one ending in `.skv`, `.org.json`, `.pdf.json` or `.netstructure` stays JSON; any other is written as YAML with its first change.

### 19.1 A PDF document: a file about a PDF file

A PDF document (`adp/document-pdf`) names a PDF file of the project and holds the passages of it that are marked. The PDF file itself is a file like any other, which Plicea never changes:

```yaml
id: c3h4uradglho8pxqbgl8adzff
name: "Data quality policy"
kind: adp/document-pdf@0.0.1
pdf: "data-quality-policy.pdf"
passages:
  - { id: 511lpmp5pj8iildl5d1ltnvhl, name: "Missing readings", page: 1, quote: "When more than two percent of the readings of a day are missing, the demand forecast of the next day is no longer reliable.", before: "A gap in the meter readings does not stay where it began. ", after: " The forecast error then grows", kind: sentence }
```

| Key | What it holds |
| --- | --- |
| `pdf` | The PDF file by its path from the folder the document is in, with `/` between its parts and `..` for a folder up; empty until one is chosen |
| `passages[].id` | The passage's id, 25 characters long. A passage that is linked with an item of another document has the id of that item |
| `passages[].name` | What it is called, here and in every document it is linked with |
| `passages[].page` | The page it was marked on, counted from 1 |
| `passages[].quote` | What it says, a line of the page and the next with a space between them |
| `passages[].before`, `passages[].after` | A little of what stands before and after it, which tells it from another place that says the same |
| `passages[].kind` | `sentence`, `paragraph` or `text` |

A passage has no place on the page in the file: it is found by what it says, on its page first and then on every other, whatever spaces, line ends and hyphens at a line end are between its words. So a newer edition of the PDF file can take the place of the old one, and each passage is where its words are now. One whose words are gone is kept, and is a row in the Problems, as is a PDF file that is not there, is none, or is locked with a password.

### 19.2 A Tension graph: what people want of the same values

A Tension graph (`adp/knowledge-tension-graph`) is one `<name>.adp` file, which says what it is and holds the document. A `<name>.tg` file of before, which holds the document alone and is named by its level, is still read:

```yaml
id: 9c3e7a1m5k2p8x0d4s6t1w3yb
name: "What a warm home costs"
kind: adp/knowledge-tension-graph@0.0.1
values:
  - { id: 6f1p7x0c2m9k4d8s5t3w1y7zb, name: "Heating", low: "off", high: "full", at: 50 }
  - { id: 2k8r5v1n7q0j3h6g9f4d8s1ax, name: "Energy bill", low: "low", high: "high", at: 50 }
parties:
  - { id: 9w3e6r1t8y5u2i7o0p4a1s6df, name: "Desk by the window" }
  - { id: 4z7x1c9v5b2n8m3l6k0j7h2gq, name: "Budget", need: true }
wishes:
  - { id: 1q5w9e3r7t2y6u0i4o8p1a5sd, party: 9w3e6r1t8y5u2i7o0p4a1s6df, value: 6f1p7x0c2m9k4d8s5t3w1y7zb, wants: 80, room: 10, strength: 3, because: "It is cold there." }
influences:
  - { id: 7m2n6b0v4c8x3z9l5k1j6h2gf, from: 6f1p7x0c2m9k4d8s5t3w1y7zb, to: 2k8r5v1n7q0j3h6g9f4d8s1ax, effect: 70, certainty: known }
attempts: []
```

| Key | What it holds |
| --- | --- |
| `values[]` | What the question is about, in their order round the wheel: `low` and `high` say what its two ends are, `at` where it is set, from 0 to 100, and `decided` is `true` where somebody decided it |
| `parties[]` | Who has a stake; `need` is `true` for a need of the situation, which nobody speaks for |
| `wishes[]` | What a party `wants` of a value, from 0 to 100, how much `room` it gives to both sides, from 0 to 50, its `strength`, from 1 to 5, and `because` of what |
| `influences[]` | A value that follows from another: its `effect` in percent, from -100 to 100, its `certainty` (`known`, `likely` or `guess`), and who `claimed` it |
| `attempts[]` | A setting that was kept: its `name` and its `settings`, a value and where it was |

Who is satisfied, who is left out and where a value is that follows from others is worked out and never written. A wish, an influence or an attempt that names a value or a party that is not there is a warning in the Problems.

### 19.3 A calendar: Markdown with a header

A calendar (`adp/knowledge-calendar`) is one `<name>.xcl` file. It is Markdown: a header between two lines of `---`, any text, and then every entry under a heading of the second level, which is its title. The list right under the heading holds what the entry has, and what follows the list is its description:

```markdown
---
title: Operations calendar
description: What the people who run the platform do, and when.
---

Times are those of Utrecht.

## Stand-up

- id: f1s86lk1mwv1l3fc23uqwkyrv
- start: 2027-01-04 09:15
- end: 2027-01-04 09:30
- repeats: weekly on Monday, Wednesday until 2027-06-30
- skips: 2027-01-06
- color: blue
- icon: users
- tags: team

What is done, what comes next, and what is in the way.

## Security audit

- id: 6f1p7x0c2m9k4d8s5t3w1y7zb
- start: 2027-01-18
- end: 2027-01-22
```

| Field | What it holds |
| --- | --- |
| `id` | What the entry is called by, whatever its title is: a ShortGuid of 25 characters. An entry a person types without one gets one with the first change of it |
| `start`, `end` | A day (`2027-01-18`) for an entry of entire days, whose end is the last day of it, or a day and a time (`2027-01-04 09:15`). Without an `end` it takes that day, or an hour. Times are those of the place the calendar is about: the file names no time zone |
| `repeats` | How it recurs: `daily`, `weekly`, `monthly` or `yearly`, or `every 2 weeks`; then `on Monday, Friday` for weeks or `on the last Friday` for months; then `until 2027-06-30` or `for 5 times`. A month without the day is passed over |
| `skips` | The days on which an entry that recurs is left out, with a comma between two |
| `color` | `blue`, `green`, `red`, `yellow`, `purple`, `orange`, `teal` or `muted` |
| `icon` | The name of an icon of Plicea |
| `tags` | Words the entry is found by, with a comma between two |
| `link` | The id of the item of the project it leads to |

A field Plicea does not know is kept, and so is what the header holds. An entry that is not changed keeps the lines a person gave it. A line of a description that starts with `## ` is written `\## `. A time or a rule that cannot be read, an entry that ends before it starts, and a color that is none of these are rows in the Problems.

The day a week starts on, the view and what is searched for are how a person looks at a calendar, and never in the file: the first is a setting of the tool ([settings-schema.json](../src/tools/adp-users/knowledge-calendar/0.0.1/settings-schema.json)).

### 19.4 A Values compass: values that are weighed two by two

A Values compass (`adp/knowledge-values-compass`) is one `<name>.adp` file, which says what it is and holds the document:

```yaml
id: dm4wibe9sbg79d90vaekjegpy
name: "What guides me"
kind: adp/knowledge-values-compass@0.0.1
scale: "choice"
reflect: 5
values:
  - { id: 3hnqtpu4oguyfqwj3zy699r82, name: Courage, lacking: Cowardice, excess: Recklessness }
  - { id: 5zf8yvvdo7u6y39idokshfrui, name: Honesty }
comparisons:
  - { id: 2kqxa0tzychl9fz1l3feyj0ph, from: 3hnqtpu4oguyfqwj3zy699r82, to: 5zf8yvvdo7u6y39idokshfrui, by: more, because: "Without it courage serves nobody." }
```

| Key | What it holds |
| --- | --- |
| `scale` | What a comparison asks: `choice`, which of the two matters more, or `degrees`, also whether by much |
| `reflect` | How many of the most valued are thought through as virtues, from 1 to 20 |
| `values[]` | What is weighed, in their order round the compass, each with its `description`, and as a virtue what there is where there is too little of it (`lacking`) and too much (`excess`), the `situation` in which it counts and an `example`; all of these may be left out |
| `comparisons[]` | An answer: `to` matters more than `from`, `by` as much as `more` or `much` says; they matter as much where it is `equal`, and `skipped` is no answer yet. `because` says why |

Where a value stands, how many comparisons are left and which answers contradict each other is worked out and never written. A comparison that names a value that is not there, or two of the same values, is a warning in the Problems. Answers that contradict each other are none: the compass shows them in red and lists them.

### 19.5 An SDG evaluation: a file beside the document it weighs

An SDG evaluation (`adp/knowledge-sdg-evaluation`) is one `<name>.sdge.adp` file. It says what one document of the project, in Markdown (`.md`, `.markdown`), HTML (`.html`, `.htm`) or PDF (`.pdf`), does for the 17 Sustainable Development Goals and their 169 targets. That document is only read; everything that is said of it is in this file:

```yaml
id: 7zd5klm9baty6e3wt4b4bt6x7
name: "Energy resolution and the SDGs"
kind: adp/knowledge-sdg-evaluation@0.0.1
document: "a-res-80-142.md"
passages:
  - { id: 19abya408qjsvstbczlj32606, name: "More renewable energy", quote: "increase the global share of renewable energy", before: "ustainable and modern energy,", after: ", improve the inclusion of dev" }
verdicts:
  - { id: 7l63tvo2xelg5z26ltieuhp04, passage: 19abya408qjsvstbczlj32606, target: "7.2", direction: for, substance: partly, reason: "It asks every government for more.", missing: "It names no share and no year.", by: Agent, proposed: true }
noConnection:
  - { target: "14.1", by: Agent, proposed: true }
linkedTargets: []
tensions:
  - { id: 2utj30rcytp4vyi1zzgmjpyin, a: "7.3", b: "9.4", score: 2, reason: "A smart grid is an upgrade and wastes less.", by: Agent, proposed: true }
```

| Field | What it holds |
| --- | --- |
| `document` | The path of the document from the folder this file is in; empty until one is chosen |
| `passages` | The stretches of the document that were marked. A passage is found again by its `quote`, word for word, with a little of what stands `before` and `after` it to tell two of the same words apart, and by its `page` in a PDF file. Its `name` is what it is called here and in every document it is linked with |
| `verdicts` | What somebody says a `passage` does for a `target` (its number, as `7.2`): the `direction` is `for`, `against` or `named`, the `substance` of the first two `fully` or `partly`, with a `reason` and what is `missing`. Two people who see the same pair differently each have a verdict |
| `noConnection` | The targets that were weighed and that the document has nothing to do with. A target that is in no verdict and not here was not weighed yet |
| `linkedTargets` | The id a target has once it is linked with an item of another document |
| `tensions` | How two targets the document touches (`a`, `b`) work on each other: a `score` from -3 (the one makes the other impossible) to 3 (the one cannot do without the other), with a `reason` and a `source` |
| `by`, `proposed`, `accepted` | Who said it. What the agent adds is `proposed: true` until a person accepts it, whose name is then `accepted` |

A space, a line end and a hyphen at the end of a line make no difference in finding a quote. A passage whose words the document no longer holds, a verdict on a passage or a target that is not there, a document that is not there or cannot be read, and one whose name ends in none of the endings above are rows in the Problems. The goals and their targets are in no file: the tool holds them.

The view, the goals and sections that are opened, the filters and what is searched for are how a person looks at an evaluation, and never in the file.

### 19.6 A Path dependency graph: steps, ways with a door, and gravity

A Path dependency graph (`adp/knowledge-path-dependence`) is one `<name>.adp` file, which says what it is and holds the document:

```yaml
id: 1rmlgnrgvyhb9mbmcwxcfnd7e
name: "Why we stay with it"
kind: adp/knowledge-path-dependence@0.0.1
steps:
  - { id: 3hnqtpu4oguyfqwj3zy699r82, name: "Paper forms", x: 0, y: 0, when: "1995" }
  - { id: 5zf8yvvdo7u6y39idokshfrui, name: "The same forms on a screen", x: 240, y: 0, icon: keyboard }
ways:
  - { id: 2kqxa0tzychl9fz1l3feyj0ph, from: 3hnqtpu4oguyfqwj3zy699r82, to: 5zf8yvvdo7u6y39idokshfrui, happened: taken, pull: 60, distance: 10 }
gravity:
  - { id: 6r1c0y8hsm4nq2vd7kzexw9tb, name: "Everybody knows them", step: 3hnqtpu4oguyfqwj3zy699r82, strength: 40, x: 5, y: 110 }
```

| Key | What it holds |
| --- | --- |
| `steps[]` | What happened or could happen, by the top left corner of its box (`x`, `y`), with `when` it was in any words, a `note` and an `icon` of Plicea; the last three may be left out |
| `ways[]` | A way `from` one step `to` another. `happened` is what happened at its door: `taken` (it became the main path), `opened`, `ajar` (it opened a little), `shut`, `untried` or `unknown`. `pull` is how strongly it draws by itself and `distance` how far it departs from what is there, both from 0 to 100. A `name`, a `note` and an `icon` may be left out |
| `gravity[]` | What holds everybody on the path from a `step` on, with its `strength` from 0 to 100, its place, and a `note` and an `icon` that may be left out |

How much gravity there is at a step, which doors open against it and where the main path goes is worked out and never written. A way or a gravity that names a step that is not there, a way from a step to itself, two ways between the same steps and two ways out of one step that are both `taken` are warnings in the Problems. That the values say something else than what happened is none: the graph shows it.

### 19.7 A Socio-technical configuration: a wheel for every topic

A Socio-technical configuration (`adp/knowledge-socio-technical-configuration`) is one `<name>.adp` file, which says what it is and holds the document:

```yaml
id: 4k2vd0g8tq1m7c5zr9xj3hb6n
name: "The electric home"
kind: adp/knowledge-socio-technical-configuration@0.0.1
rings:
  - { id: 03cs8u0n7lvu9qg3abqup7p56, name: "Infrastructure" }
  - { id: a8t063q8hel6hoziql7h9yqjk, name: "Aspects" }
segments:
  - { id: 5zccy6ryrfzkgl2whz8bi58wz, name: "Artifact", ring: a8t063q8hel6hoziql7h9yqjk }
  - { id: 336ywkwrrk3w6qbcutw9stgj4, name: "Finance", ring: a8t063q8hel6hoziql7h9yqjk }
topics:
  - { id: bx84dbfh7c6wq63aal2femvym, name: "Rooftop solar", color: yellow }
  - { id: 65eg80tn8tvv5iipqrhjbf5zp, name: "Home battery", color: green, x: 420, y: 0 }
elements:
  - { id: dplxmhepeoh69crn3vqretv4z, name: "Room on the street cable", in: 03cs8u0n7lvu9qg3abqup7p56, state: strained, topics: [bx84dbfh7c6wq63aal2femvym, 65eg80tn8tvv5iipqrhjbf5zp] }
  - { id: 5nphas7y36dpdt98whfbdpja3, name: "Inverter", in: 5zccy6ryrfzkgl2whz8bi58wz, state: present, topics: [bx84dbfh7c6wq63aal2femvym] }
alike:
  - { id: 7m1qz4c9x0t5w8e2r6y3u1i0p, a: dplxmhepeoh69crn3vqretv4z, b: 5nphas7y36dpdt98whfbdpja3, why: "Both limit what the roof can feed in." }
```

| Key | What it holds |
| --- | --- |
| `rings[]` | The rings of every wheel, from the middle outward |
| `segments[]` | The segments a `ring` is cut into, in their order round the wheel; a ring without segments is not cut |
| `topics[]` | The topics, each with a wheel of its own in its `color`. The middle of its wheel (`x`, `y`) is there only where a person put it; left out, the wheels stand in a circle. A `note` and an `icon` of Plicea may be left out. With one topic the document is a socio-technical configuration as its template has it |
| `elements[]` | What a topic rests on: `in` is the id of its segment, or of its ring where that ring is not cut, `state` is `present`, `needed` (and not in place) or `strained`, and `topics` the ids of the topics that rest on it, one at least. A `note` and an `icon` may be left out |
| `alike[]` | Two elements (`a`, `b`) that are not the same and look alike, with `why` |

What two topics share, and so the bridge between their wheels, is counted from the elements and never written. Two parts with one id, a segment of a ring that is not there, an element in a place that is not there or in a ring that is cut, an element that names a topic that is not there or names one twice, an element of no topic, and a pair that names an element that is not there or the same one twice are warnings in the Problems.

### 19.8 A Target audience personas diagram: topics, personas and opinions

A Target audience personas diagram (`adp/knowledge-target-audience-personas`) is one `<name>.adp` file, which says what it is and holds the document:

```yaml
id: 4p0ahg3xk1yq8w2n5s7cv9dbt
name: "Who the night bus is for"
kind: adp/knowledge-target-audience-personas@0.0.1
topics:
  - { id: 2w6f0rkq3u9ym1xn8h5tdzjae, name: "A bus at night", x: 308, y: 0, color: blue, icon: truck }
personas:
  - { id: 7c1nbv4ze0gs8k2qpl6hwyt3o, name: "Works night shifts", x: 0, y: 0, color: teal }
opinions:
  - { id: 1h9dmy5rj7xq0t3wb8k2uznfc, persona: 7c1nbv4ze0gs8k2qpl6hwyt3o, topic: 2w6f0rkq3u9ym1xn8h5tdzjae, name: "Would take it every week", color: green }
aspects:
  - { id: 5s2kx8uw0vq4f7jb1czn9ymrd, of: persona, name: Goals }
texts:
  - { of: 7c1nbv4ze0gs8k2qpl6hwyt3o, aspect: 5s2kx8uw0vq4f7jb1czn9ymrd, text: "To be home before the children wake." }
```

| Key | What it holds |
| --- | --- |
| `topics[]` | What the personas have an opinion on, by the top left corner of its box (`x`, `y`), with a `color` and an `icon` of Plicea that may be left out |
| `personas[]` | Who the target audience is, likewise; a persona has no icon of its own |
| `opinions[]` | What a `persona` thinks of a `topic`, in a few words as its `name`, with a `color`; both may be left out. A persona has one opinion on a topic at most |
| `aspects[]` | The entries of the panel of descriptions, in their order: each describes everything of the sort in `of`, which is `topic`, `persona` or `opinion` |
| `texts[]` | What is written of one topic, persona or opinion (`of`) under an entry (`aspect`). Nothing is kept for an entry nothing is written under |

A `color` is `blue`, `green`, `red`, `yellow`, `purple`, `orange`, `teal` or `muted`. An opinion that names a persona or a topic that is not there, a second opinion of a persona on one topic, two entries of a sort with one name and a text of something that is not there are warnings in the Problems.

### 19.9 A Kanban board: columns, swimlanes and items

A Kanban board (`adp/knowledge-kanban-board`) is one `<name>.adp` file, which says what it is and holds the document:

```yaml
id: 1o7c5x0vq2m9gk4tzb8hwe3nd
name: "Summer fair"
kind: adp/knowledge-kanban-board@0.0.1
columns:
  - { id: 3lh0i9x6e3j5y9b4j1k6vrtin, name: "To do" }
  - { id: 7sb44ockzqtjnxhja6m4rdnv9, name: "Doing", color: blue, limit: 3 }
lanes:
  - { id: 42yfswbvnuu1xggbpryp6febo, name: "Food", color: orange }
items:
  - { id: eq37p8mmf26bx699g36tz7u98, title: "Find a baker", column: 3lh0i9x6e3j5y9b4j1k6vrtin, lane: 42yfswbvnuu1xggbpryp6febo, text: "For **200** people.", assignee: "Ana", tags: [bread] }
```

| Key | What it holds |
| --- | --- |
| `columns[]` | The columns from left to right, each with a `name`, and where it is given a `color` and the `limit` of how many items it holds at most |
| `lanes[]` | The swimlanes from top to bottom, each with a `name` and where it is given a `color`; empty on a board without any |
| `items[]` | The items, in the order they have in their place: a `title`, the `column` and, where it is in one, the swimlane (`lane`) it is in. The rest may be left out: what it is about in Markdown (`text`), who does it (`assignee`), its `tags`, a `color`, and the id of the item of the project it leads to (`link`) |

A `color` is `blue`, `green`, `red`, `yellow`, `purple`, `orange`, `teal` or `muted`. An item in a column or a swimlane that is not there, which shows in the first column and in no swimlane, and a column that holds more than its limit are warnings in the Problems.

## 20. An image: a picture file as it is

An image (`adp/document-image`) is one picture file, an element of its level: `.png` for a new one, and `.jpg`, `.jpeg`, `.bmp` or `.gif` where a file has one of those endings. Plicea keeps nothing of its own in it or beside it:

- What is done to the picture, turning, mirroring, cropping and adjusting it and drawing on it, is written into its pixels, in the format the file has. What the file holds decides that, not its ending. A picture of another format that is put in its place is written in the file's own.
- A file that was only looked at is not written, and Undo puts back the bytes that were there.
- A PNG file keeps how large its pixels are (`pHYs`), and a JPEG file its Exif data, such as when, where and with which camera it was taken, but for the small preview in it, which would show the old picture. Turning a photo turns its pixels, so its Exif orientation becomes the normal one. A color profile is left out, since the pixels are written in sRGB.
- A GIF or PNG file that holds an animation is only shown, because writing it would leave one still picture.

A file ending in one of these that holds no picture of these formats is an error in the Problems; an empty one asks for a picture. So that a picture goes through everything a text goes through, a tool reads and writes it as the base64 of its bytes; the file itself holds the bytes. It may be at most 64 MB.

An image of an earlier version of Plicea is a file ending in `.image.json`, which names a picture file and holds what was done to it. It is a warning in the Problems, and its page makes a picture file of it with everything that was drawn.

## 21. An SVG drawing: an SVG file as it is

An SVG drawing (`adp/document-svg`) is one `.svg` file, an element of its level, in the Scalable Vector Graphics that browsers and drawing programs read and write. Plicea adds nothing of its own to the format:

- An element is known by its `id`. One that has none is known by its place until it is linked with an item of another document, which gives it an id. An element drawn in Plicea has one from the start: a letter and 25 characters.
- What an element is called is its `<title>`, which a browser shows as its tooltip.
- A change is written over just the attributes, the text or the elements it concerns. The rest of the file, with its comments, its line ends, its style sheets and what Inkscape, Illustrator or Figma keep in it for themselves, stays to the character.
- A move is written into the places of a shape (`x`, `cx`, `d` and so on) where nothing turns or scales it, and into its `transform` otherwise. A color is written where the element has it: in its `style`, or else as an attribute.
- A picture that is added is held in the file as a `data:` address, so that the file stays one file.

A file that is no well-formed XML or whose root is not `svg` is shown as its text, or as a designer that says what is wrong, and is an error in the Problems on the line it is wrong. So is a size, a path, a transform or a `viewBox` that cannot be read. Warnings are an id used twice, a reference to an element that is not there, and what the file brings that Plicea does not run or show: scripts, event handlers, `foreignObject`, and pictures, fonts and style sheets from elsewhere.

## 22. A GitHub Actions workflow: GitHub's file as it is

A GitHub Actions workflow (`adp/github-actions`) is one `.yml` or `.yaml` file, an element of its level, in the workflow syntax of GitHub. GitHub reads workflows from `.github/workflows` at the root of a repository, and Plicea shows and changes each file where it is:

- A change is written over just the lines it concerns. The rest of the file, with its comments, its empty lines, its quotes and its line ends, stays to the character. A change that could not be read back as what was meant is refused, as one of a value that is shared through a YAML anchor.
- Where a job stands on the canvas is worked out from the jobs it waits for (`needs`) and is not in the file.
- A job is known by its key under `jobs`. One that is linked with an item of another document shares its id with it, which is kept in one comment line, `# links: <job>=<id>`, that GitHub passes over.

A file that is no YAML, or that GitHub would refuse, is an error in the Problems at its line: no event that starts it, a job without a runner or steps, a job that waits for one that is not there or for itself, a step with neither an action nor commands or with both, a time that is no schedule, or a call of a workflow of the same repository that is missing or cannot be called.

## 23. A 3D scene and its models: USD and glTF files as they are

A USD scene (`adp/scene-usd`) is one `.usda` file, a layer of [Universal Scene Description](https://openusd.org) in its text form, an element of its level. The models it places are glTF files of the project: a glTF model (`adp/scene-gltf`) is a `.gltf` file, with the `.bin` and picture files it names beside it, and a GLB model (`adp/scene-glb`) is a `.glb` file that holds them all. Plicea adds nothing of its own to the formats:

- A prim of a scene is known by its path (`/Substation/Transformer_T1`), and a part of a model by its list and its place in it (`nodes/3`, `materials/0`), as the files themselves refer to them.
- A scene places a model by a reference to its file (`prepend references = @./models/transformer.glb@`), a path from the folder of the scene. A model names its buffers and pictures the same way (`uri`).
- A change to a scene is written over just the prim, the property or the metadata it concerns. The rest of the file, with its comments, its empty lines and what another program keeps in it, stays to the character.
- A change to a model is written into its JSON, with the indentation the file had. Of a `.glb` file the binary buffer stays byte for byte.
- Where a prim stands is written as the three operations `xformOp:translate`, `xformOp:rotateXYZ` and `xformOp:scale`, in that order, and where a node stands as its `translation`, `rotation` and `scale`. A prim placed by other operations or by a matrix is shown where it is and is not moved by hand.
- A material of a scene reads its color from a picture through two shaders under it, as other programs that read USD expect: a `UsdUVTexture` that names the file (`asset inputs:file = @./textures/gravel.png@`) and a `UsdPrimvarReader_float2` that reads the texture coordinates `st`, with `inputs:diffuseColor.connect` of its surface leading to the first. A material of a model names a texture, which names an image, which names the file (`uri`); an image and a texture that show a file already are used again.
- A prim that moves has those operations written as values over time (`double3 xformOp:translate.timeSamples = { 0: (0, 2, 0), 48: (4, 2, 0), }`): a key is one of its times with the value there, one to a line, in the order of their times. Setting the first key of a prim writes all three operations so, as the prim stood, and taking the last key of an operation away makes it say that one value again. A layer that says no `endTimeCode` gets a `startTimeCode` and an `endTimeCode` with its first key, two seconds apart or as far as the key reaches.

A scene whose text cannot be read is an error in the Problems on the line it goes wrong, and so are a property written twice, a value that is not one its attribute takes, a material binding that leads to no material, a mesh whose points and faces do not fit and a file it names that is not there; a path that leads to no prim, an operation its order does not name, a layer without a default prim and a file that is not shown here are warnings. Of a model the errors are what glTF 2.0 refuses: an index that leads to nothing, an accessor that reaches past its buffer, a buffer shorter than it says, a list that is empty, a file it names that is not there; an extension that is not decoded or not known, a rotation that is no turn and a file outside the project are warnings. A binary USD file opened as a text scene is said to be so and is not read there.

A scene story (`adp/scene-story`) is one `<name>.adp` file in YAML beside the scene it is about, written by the rules of section 19: after what identifies it, `story` is the version of the form (1) and `scene` the path of a `.usda` file from the folder the story is in, never out of it. `shots` is the storyline, in its order: each shot has an `id`, a `name`, the `seconds` it is shown (0.1 to 3600), and where given the `camera` it is seen through (the path of a Camera prim), the time codes it runs `from` and `to`, and its `caption`. `interactions` say what a click does: each has an `id`, a `name`, the prim that is clicked (`on`, a path; a click on anything under it counts), and `does`, which is `go` with the id of a `shot`, or `say` with a `text`. `effects` are drawn on the scene: each has an `id`, a `name`, a `kind` (`smoke`, `sparks`, `glow` or `pulse`), the prim it is drawn at (`on`), and where given its `color` (`#rrggbb`), its `size` (above 0, 100 at most; 1 where not given) and the ids of the `shots` it is drawn in, every shot where none is named. Every id is a ShortGuid. The scene is read beside the story when either changes: a scene that is not there, a camera that is none, a prim the scene does not have, a shot that is not there and a time code outside what the scene moves over are in the Problems. Plicea never writes the scene for a story.

```yaml
id: 1ed7zg1kzwnaw511br7rhzwsr
name: "Morning round"
kind: adp/scene-story@0.0.1
story: 1
scene: "riverside-substation.usda"
shots:
  - { id: 6x0m4k2p9q1r8s7t5u3v0w2y4, name: "Transformer T1", camera: "/Substation/TransformerCamera", from: 0, seconds: 5, caption: "Transformer T1 runs warm." }
interactions:
  - { id: 0a9b8c7d6e5f4g3h2i1j0k9l8, name: "Open transformer T1", on: "/Substation/Transformer_T1", does: go, shot: 6x0m4k2p9q1r8s7t5u3v0w2y4 }
effects:
  - { id: 7m6n5o4p3q2r1s0t9u8v7w6x5, name: "Warm cooling", kind: smoke, on: "/Substation/CoolingFan_T1", size: 0.6, shots: [6x0m4k2p9q1r8s7t5u3v0w2y4] }
```

A binary USD scene (`adp/scene-usd-binary`) is one `.usdz`, `.usdc` or `.usd` file: a package, which is a zip archive that holds a layer first and the pictures it uses, each kept as it is, or a crate file, the binary form of a layer. Plicea reads it to show it and never writes it. A file that is none of these is an error in the Problems, and so are a crate file that cannot be read, a package whose first file is no layer and a file of a package that is compressed; a file of a package that does not start at a multiple of 64 bytes is a warning.

## 24. A building information model: an IFC file as it is

A BIM model (`adp/construction-bim-ifc`) is one IFC file, an element of its level: an `.ifc` file, the text form of STEP (ISO 10303-21), or an `.ifcxml` file, the same model as XML. A new one is an `.ifc` file of IFC4; a file of IFC2x3 or IFC4x3 stays what it is. Plicea adds no file beside it and nothing to the format:

- An element is known by the number of its entity in the file (`#120`) while it is open, and by its `GlobalId` to other programs. Both stay as they are.
- A change is written over just the entities it concerns. The rest of the file, with its comments and what another program keeps in it, stays to the character. New entities come after the last one, one a line; in ifcXML what is added comes at the end of the document.
- Lengths are kept in the unit the file counts in, and shown in meters.
- A parameter is a property of the project in the property set `Plicea_Parameters`: a length or a number, with its formula, where it has one, as the description of the property (`=FloorHeight - 0.25`).
- A measure that follows a formula is named in the property set `Plicea_Formulas` of its element, its type or its storey, with the formula as its text. The shape in the file is always the one the formula last came to, so a program that knows nothing of the sets shows the building as it is.
- While others work on the same file in a collaboration, what is added takes its numbers from a random place further on, so that two people who add at the same moment do not give the same ones.

## 25. A report: an RDL or a JRXML file as it is

An RDL report (`adp/reporting-rdl`) is one `.rdl` file, an element of its level, in Microsoft's Report Definition Language, as SQL Server Reporting Services, Report Builder and Power BI's paginated reports read it. A JRXML report (`adp/reporting-jrxml`) is one `.jrxml` file as JasperReports reads it. Plicea adds nothing of its own to either format:

- A change is written over just the elements and attributes it concerns. The rest of the file, with its comments, its line ends and what another program keeps in it, stays to the character.
- The rows a person gives a report are in the report itself, in the way its own program reads: in RDL as an `XmlData` query of an XML data source, in JRXML as the text a `CSV_READER` parameter reads. A CSV, JSON or XML file a JRXML report names is read from beside it, and its rows are changed there.
- A data set that asks a server keeps its query, which Plicea does not run. The rows shown in its place are a sample, kept in a property of the data set that the report's own program passes over.
- A part of an RDL report is known by its `Name`. One that is linked with an item of another document gets a name made of that id: `id_` and its 25 characters. A part of a JRXML report is known by its `uuid`, which is its id in Plicea too, written as Plicea writes ids.
- A JRXML file is read and written in the form it has: that of version 6, with an element for each kind of item, or that of version 7, with `<element kind="...">`. A new report is in the form of version 6.

What cannot be read, an expression that asks for a field, a data set, a parameter or a variable that is not there, and what the report's own program refuses, as an item that reaches below its band in JRXML, are errors in the Problems, each on its line. An expression that Plicea does not work out, a part it does not show and a data set without rows are warnings.
