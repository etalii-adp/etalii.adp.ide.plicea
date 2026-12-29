# The tools of the tests

A tool set the shared tests use where they need a document of some tool, so that they name no tool of Plicea and a tool of Plicea can be taken away without changing them (etalii.adp spec 110, FR-031). the tests take it from its folders while they are bundled, as they take every set (`scripts/tools.mjs`, `plicea:test-tools`); no entry point of Plicea gives it, so it is in no build. A test gives it by importing `test/support/with-test-tools.ts` first.

- `test-note` (kind `test-note`): a document that is an `.adp` of its own, a list of notes each on a line of the file, shared by a collaboration note by note. It has work beside its service (`worker/`), for the tests of that.
- `test-folder-note` (kind `test-folder-note`): a document that is the files of a folder: its notes in `notes.txt`, one on each line, beside the folder's `.adp`. Its service checks the files of the folder as a whole (`service/checks/`), for the tests of that.
