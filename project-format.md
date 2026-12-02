# The form of a project on disk

A project as files in a folder of a git repository: what a folder holds, what its settings files say, how git merges them, and what counts as an error. Version 0.1, as [spec 096](../../../specs/096-hosted-real-files-git/) has it; its contract, [project-on-disk.md](../../../specs/096-hosted-real-files-git/contracts/project-on-disk.md), is where a change to the form starts. The key words **MUST**, **MUST NOT**, **SHOULD** and **MAY** are to be read as in RFC 2119 and RFC 8174.

The modules under `src/storage/disk/` read and write this form, and know neither Node nor a page: the storage in the page uses them today, and the program that serves a real folder will. This is the form the concept's own settings files have. It says nothing of what FBL calls an `.adp` registration and changes nothing of it.

## 1. A project

A project is one folder, its **root folder**, in a git repository, at a branch or a tag. The root folder **MAY** be the repository's own root or any folder below it. Everything of a project is inside its root folder.

The root folder **MUST** hold a file named `.adp` whose `kind` is `adp/structure-solution@0.0.1`.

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

A project's root folder **MUST** also hold:

- `.gitignore`, with the lines `.user.adp` and `preview.cache`. A program that makes a project writes them; a program that opens one without them reports it as a warning and writes nothing.
- `.gitattributes`, with the line `.adp text eol=lf merge=union` (section 7).

## 3. `.adp`: the settings of a folder element

A YAML 1.2 document, in UTF-8 without a byte order mark, with LF line endings, ending in one newline. Its keys, in the order they are written:

| Key | Holds | Written |
| --- | --- | --- |
| `id` | The element's id: a ShortGuid, 25 characters of `0-9a-z` | Always |
| `name` | The element's name, as the person gave it | Always |
| `kind` | The element's kind with its version, as `adp/structure-group@0.0.1` | Always |
| `icon` | An icon chosen in place of the icon of its kind | When chosen |
| `view` | `logical` or `files`: how the folder shows to everyone | When not `logical` |
| `showAllFiles` | Whether the files git ignores show too | When `true` |
| `accepts` | The kinds the level takes, as a list on the key's own line | When the level says so itself |
| `link` | For a link only: `repository`, `ref`, `root` (section 8) | For a link |
| `children` | The elements of the level (section 4) | When it has any |
| `canvas` | What is on the level's canvas: places, arrows and notes (section 5) | When it has any |

The JSON Schema of each kind's `.adp` is the `tools-settings-schema.json` in that tool's folder, with what the kinds share in `tools-settings-common-schema.json`; a reader **MUST** check a file against the schema of the kind it names. A key the schema does not know is an error (section 9): a program does not guess what it means, and does not write a file it cannot read whole.

Lines of comment before the first key are kept when a program writes the file. A comment anywhere else is not.

A writer **MUST** write a key only when the table says so, **MUST** keep the order of the keys, and **MUST NOT** change a file when nothing it holds changed.

Every line of the file is whole by itself: a key with its value, a key that starts a list, or one entry of a list between braces. Only `link` has lines below it, and it has no list. A text is written between double quotes on its line, with a line end in it as `\n`. This is what lets git merge the file line by line (section 7): a line that is whole stays readable wherever a merge puts it.

```yaml
id: 0a1b2c3d4e5f6a7b8c9d0e1f2
name: "Data"
kind: adp/structure-area@0.0.1
accepts: [adp/data-pipeline, adp/analysis-query]
children:
  - { id: 0c5f1d3e8a9b47d2a6e0f1b2c, folder: meter-readings }
  - { id: 0b7e2a4c9d1f43e8b5a6c7d8e, file: outage-report.sql, name: "Outage report", kind: adp/analysis-query@0.0.1 }
canvas:
  - { place: 0c5f1d3e8a9b47d2a6e0f1b2c, x: 0, y: 95 }
  - { from: 0c5f1d3e8a9b47d2a6e0f1b2c, to: 0b7e2a4c9d1f43e8b5a6c7d8e }
  - { note: 0d4e5f6a7b8c9d0e1f2a3b4c5, by: "Priya Nair", at: "2026-11-30T16:05:00Z", colour: yellow, box: { x: 300, y: -75, width: 250, height: 176 }, text: "**Before the release**\n- [ ] Tariff classes" }
```

## 4. `children`: the elements of a level

A YAML list in block style, each entry one line in flow style. There are two forms of entry, and the second has two uses:

```yaml
children:
  - { id: 0c5f1d3e8a9b47d2a6e0f1b2c, folder: meter-readings }
  - { id: 0b7e2a4c9d1f43e8b5a6c7d8e, file: outage-report.sql, name: "Outage report", kind: adp/analysis-query@0.0.1 }
  - { id: 0a1b2c3d4e5f6a7b8c9d0e1f2, file: setup.sql, name: "setup.sql", kind: adp/structure-file@0.0.1 }
```

| Form | For | Keys |
| --- | --- | --- |
| A folder element | A child that is a folder with an `.adp` of its own | `id`, `folder`: the folder's name. Its name, kind and icon are in its own `.adp` |
| A file element | A child kept as one file | `id`, `file`: the file's name, `name`, `kind`, and `icon` when chosen |
| A plain file | A file beside the elements that is entered | The keys of a file element, with the file's name as its `name` and `adp/structure-file` as its `kind` |

Rules:

- The order of the list is the order of the elements in the level.
- An `id` **MUST** be carried by one element of a project. The `id` of a folder entry **MUST** be the `id` in that folder's `.adp`.
- `folder` and `file` are names in the folder itself, never a path. A name **MUST NOT** hold `\ / : * ? " < > |` or a control character, end in a space or a dot, be a name Windows reserves (`CON`, `NUL`, `COM1` and the like), or differ from another name in the folder only in case.
- A new element is given the name `rules.ts` makes of its name (`slug`), with the ending of its kind for a file element.
- A writer adds a new entry as the last line of the list. It rewrites no other line.
- A plain file is no element: it shows where the files of the folder show, and never in the hierarchy. The plain files show first among the files beside the elements, in the order of their entries, and the files nobody entered after them in the order of their names.
- A file beside the elements that has the ending of a kind the level takes **MUST** be entered as a plain file, since it would read as an element of that kind otherwise. Another file beside the elements is entered only to give it a place among the files.

What is on disk and not in the list:

- A subfolder with an `.adp` that no entry names is an element of the level all the same, after the entered ones, in the order of their names.
- A file that no entry names is shown as an element of the kind its ending gives it when exactly one kind the level takes has that ending, and as a file beside the elements otherwise. Until it is entered its id is made from its path, and is not kept.
- A level takes the kinds its `accepts` names, or else the kinds its own kind names, or else the kinds any folder takes.
- A kind that is kept as the files of a folder, as a pipeline is kept as `pipeline.did`, `mapping.yaml` and `transform.sql`, has those files for itself: they are never elements of it, whatever their ending. Its document is the first of them. Of the other files nobody entered, such a folder takes only the kinds its kind names.
- An element nobody entered is entered the next time a program writes this `.adp` for any change. A file is entered under the id it goes by, the one made from its path, so that a window that shows it keeps it; where another element carries that id already, as a file that was entered from the same path and moved since, it is entered with a new id. A program **MUST NOT** write an `.adp` only to enter it.

An element kept inside the file of another, as an entity type in the file of its model, has no entry. It is addressed as `<file>#<name>` and is read from that file by its tool.

## 5. `canvas`: what is on the canvas of a level

A YAML list in block style, each entry one line in flow style, in the order the entries were put there. There are three forms of entry:

| Form | For | Keys |
| --- | --- | --- |
| A place | Where an element of the level is | `place`: the element's id, `x`, `y` |
| An arrow | A flow from one element of the level to another | `from` and `to`: the ids of the two |
| A note | A note for everyone who opens the level | `note`: the note's own id, `by`, `at`, `colour`, `box` with `x`, `y`, `width` and `height`, and `text`: its Markdown |

A writer changes the line of the entry that changed, and adds a new entry as the last line of the list.

## 6. `.user.adp`: what one person set

A YAML document with the same rules of writing. Its keys: `view` and `showAllFiles`, where the person set them for this level, and `canvas`, with the places the person gave the elements for themselves and no other form of entry. Its schema is `#/$defs/userSettings` of the kind's schema. It is never committed.

## 7. Merging

`.adp` files are merged with git's own `union` merge: where two sides changed the same place, the lines of both are kept. Two people who each change a level therefore merge without a conflict.

A union merge can leave what neither side wrote: a list twice, an entry under the other list, the lines between two changes twice. Since every line is whole by itself, all of it can be read. A reader **MUST** read it as follows, and a writer **MUST** write the file clean at its next change:

| Found | Read as |
| --- | --- |
| `children` or `canvas` more than once | One list each, in the order of the file |
| An entry under the other list | What it is by its keys: `folder` or `file` an element, `place` a place, `from` an arrow, `note` a note |
| The same entry twice | One entry |
| The place of one element twice | The last one, where the first was |
| A note with one id twice, with another text, colour or box | Two notes: the later one under an id made from what it holds, so that neither person's words are lost |
| Two different entries of one element | An error (section 9) |
| Any other key twice, an entry that is none of the forms, or a document that is not YAML | An error (section 9) |

A merge cannot tell a line one person changed from the line as it was, where the other person added a line right beside it: it keeps both. For an element that is the error of two different entries, which a person repairs by taking the old line out; for a place one of the two holds; for a note both show, and a person deletes the old one. Git by itself would have stopped at a conflict in each of these.

`test/merge/two-clones.mjs` measures this section with git itself: two clones, each changing the `.adp` of one folder, merged ten times.

## 8. A link

A link is a folder element of the kind `adp/structure-link@0.0.1`. Its `.adp` has no `children` and no `canvas`, and has:

```yaml
link:
  repository: .
  ref: develop
  root: hosts/_experiments/hosted/examples/components/design-system
```

| Key | Holds |
| --- | --- |
| `repository` | The address of a git repository, as `git clone` takes it, or `.` for the repository the project is in |
| `ref` | A branch or a tag of it. For `.` it **MAY** be left out: the folder is then read as it is checked out |
| `root` | A folder in that repository, from its root, with `/` between its parts; left out for the repository's root |

What shows under a link is what the `.adp` in that root folder holds, as a project is read. It is read-only. In the hierarchy a link shows as the element that `.adp` is: of its kind, taking what it takes, with its elements, its files and its canvas. The id and the name it shows under are the link's own, and so is its icon where one was chosen for the link. A link **MUST NOT** lead to a folder that holds, or is held by, the project's own root folder at the same commit, directly or through another link.

## 9. Errors

Each of these is an error of the files it names. A program shows it in the error panel, and changes none of those files until it is gone:

| Error | The files it disables |
| --- | --- |
| An `id` that two elements carry | The `.adp` files that carry it, and the two elements |
| A folder entry whose `id` is not the one in the folder's `.adp` | Both `.adp` files |
| An entry whose file or folder is gone | The `.adp` that holds it |
| An `.adp` or `.user.adp` that cannot be read, or that its kind's schema refuses | That file, and with it adding to, ordering and laying out that level |
| A kind no tool knows, or a version of it that is newer than the tool | The element |
| A file that holds git's conflict markers, or that git lists as unmerged | That file. Until git is read, the markers are looked for in the settings files and in the files of the elements |
| A file its tool cannot read | That file |
| A link that cannot be followed, or that leads back to its own project | The link |
| A name that section 4 refuses, found on disk | The element |

What the root folder lacks for git, a `.gitignore` or a `.gitattributes` without the lines of section 7, is a warning: it is in the error panel and disables nothing.

A text file's error is repaired in the text itself: the error panel opens such a file as text, which is how a settings file is repaired too, or resolves it as a conflict where it is one. Nothing else writes it.

## 10. Examples

The storage in the page writes the `.adp` and `.user.adp` of every folder of its projects in this form, and the File System view shows them. A unit test checks each against the schema of its kind.
