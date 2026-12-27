/* Every error a person should act on shows in the Problems, never in a notice (Peter, 2026-12-12 and 2026-12-13): what
   failed of what was done goes through failed() (src/core/client/common/ide/failed.ts), a tool's through
   host.problems.failed. A notice (a toast) is left for a confirmation, a hint where a gesture did nothing, the refusal
   of one value typed in (Peter's ruling of 2026-12-13), and the Projects page, which shows no Problems. Each file that
   calls toast is listed here with how many calls it makes and what they say; a new call fails this test until it is
   listed, and an error belongs in failed() instead. */
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';

const KEPT: Record<string, { calls: number; why: string }> = {
  'src/core/client/admin/actions.ts': { calls: 1, why: 'what an action of the portal did (confirmation)' },
  'src/core/client/admin/git.ts': { calls: 5, why: 'git is being installed, was installed, or which git runs now' },
  'src/core/client/common/ide/app-updates.ts': { calls: 1, why: 'Plicea is the newest version (confirmation)' },
  'src/core/client/common/ide/explorer.ts': { calls: 1, why: 'what was done, with Undo (confirmation)' },
  'src/core/client/common/ide/notes/press-note.ts': { calls: 1, why: 'what was done, with Undo (confirmation)' },
  'src/core/client/common/ide/save-as.ts': { calls: 5, why: 'saving, packing and what was saved (confirmations)' },
  'src/core/client/common/ide/settings/open-settings.ts': {
    calls: 2,
    why: 'addresses typed in that are refused (one value typed in), and that the places of tools were read again (confirmation)',
  },
  'src/core/client/common/ide/storage.ts': { calls: 1, why: 'the words a command that was done answers with' },
  'src/core/client/common/ide/titlebar/titlebar-git.ts': {
    calls: 1,
    why: 'the published version is being taken again',
  },
  'src/core/client/common/ide/tools/merge.ts': { calls: 1, why: 'all conflicts are resolved (confirmation)' },
  'src/core/client/common/page.ts': { calls: 1, why: 'what is not available yet (hint)' },
  'src/core/client/projects/projects.ts': { calls: 6, why: 'the Projects page shows no Problems (Peter, 2026-12-13)' },
  'src/tools/adp-users/ai-prompt-queue/0.0.1/client/use-queue-view.ts': {
    calls: 2,
    why: 'what was copied (confirmation)',
  },
  'src/tools/adp-users/analysis-map/0.0.1/client/edit-of.ts': {
    calls: 2,
    why: 'where a drawing goes, or that it needs a layer (hints)',
  },
  'src/tools/adp-users/knowledge-causal-loop-visualization/0.0.1/client/visualize.ts': {
    calls: 2,
    why: 'no variables to visualize yet (hint), and where it was saved (confirmation)',
  },
  'src/tools/adp-users/document-image/0.0.1/client/drawn-image.ts': {
    calls: 1,
    why: 'the file an image was saved as, and the picture file made of an image of the first version (confirmations)',
  },
  'src/tools/adp-users/document-image/0.0.1/client/use-image.ts': {
    calls: 1,
    why: 'the file an image was saved as, and the picture file made of an image of the first version (confirmations)',
  },
  'src/tools/adp-users/knowledge-designer/0.0.1/client/opened/property-rows.ts': {
    calls: 1,
    why: 'an edit of the table refused (one value typed in)',
  },
  'src/tools/adp-users/knowledge-scribbles/0.0.1/client/opened/look-rows.ts': {
    calls: 1,
    why: 'a colour typed in that is no colour',
  },
  'src/tools/adp-users/knowledge-timeline/0.0.1/client/opened.ts': {
    calls: 2,
    why: 'a time typed in that is refused, an end typed in that is refused, a connection to itself',
  },
  'src/tools/adp-users/knowledge-timeline/0.0.1/client/use-timeline.ts': {
    calls: 2,
    why: 'a time typed in that is refused, an end typed in that is refused, a connection to itself',
  },
  'src/tools/adp-users/network-snmp/0.0.1/client/dialogs.tsx': {
    calls: 1,
    why: 'how many objects were read from a MIB file (confirmation)',
  },
  'src/tools/base/collaborate/0.0.1/client/panel.ts': { calls: 1, why: 'a name typed in that is too long or empty' },
  'src/tools/external/chemistry-structural-formulas/0.0.1/client/use-structural-formula.ts': {
    calls: 1,
    why: 'the SMILES that was copied (confirmation)',
  },
  'src/tools/external/code-net-tests-xunit/0.0.1/client/tests.ts': {
    calls: 1,
    why: 'how a run of the tests came out; each test that failed is in the Problems (confirmation)',
  },
  'src/tools/external/code-nodejs-tests/0.0.1/client/tests.ts': {
    calls: 1,
    why: 'how a run of the tests came out; each test that failed is in the Problems (confirmation)',
  },
  'src/tools/external/code-rust-tests/0.0.1/client/tests.ts': {
    calls: 1,
    why: 'how a run of the tests came out; each test that failed is in the Problems (confirmation)',
  },
  'src/tools/external/code-python-tests/0.0.1/client/tests.ts': {
    calls: 1,
    why: 'how a run of the tests came out; each test that failed is in the Problems (confirmation)',
  },
  'src/tools/libraries/library-dotnet/0.0.1/client/runner.ts': {
    calls: 2,
    why: 'a .NET program started, and the exit code it ended with (confirmations)',
  },
  'src/tools/libraries/library-nodejs/0.0.1/client/runner.ts': {
    calls: 2,
    why: 'a Node.js script started, and the exit code it ended with (confirmations)',
  },
  'src/tools/libraries/library-rust/0.0.1/client/runner.ts': {
    calls: 2,
    why: 'a Rust program started, and the exit code it ended with (confirmations)',
  },
  'src/tools/libraries/library-python/0.0.1/client/runner.ts': {
    calls: 2,
    why: 'a Python program started, and the exit code it ended with (confirmations)',
  },
  'src/tools/external/science-math-mathml/0.0.1/client/use-math-sheet.ts': {
    calls: 1,
    why: 'the formula that was copied (confirmation)',
  },
  'src/tools/external/science-math-openmath/0.0.1/client/use-open-math-sheet.ts': {
    calls: 1,
    why: 'the formula that was copied (confirmation)',
  },
  'src/tools/external/construction-bim-ifc/0.0.1/client/menu.ts': {
    calls: 1,
    why: 'the file a model was saved as in its other form (confirmation)',
  },
  'src/tools/external/github/github-spec-kit/0.0.1/client/opened.ts': {
    calls: 1,
    why: 'a file not read yet: try again in a moment, where a file opens (hints), what was copied (confirmation)',
  },
  'src/tools/external/github/github-spec-kit/0.0.1/client/use-spec-kit-view.ts': {
    calls: 2,
    why: 'a file not read yet: try again in a moment, where a file opens (hints), what was copied (confirmation)',
  },
  'src/tools/external/science-computation-jupyter-notebook/0.0.1/client/use-notebook.ts': {
    calls: 1,
    why: 'what was copied (confirmation)',
  },
  'src/tools/ide/ide-commit/0.0.1/client/commit.ts': { calls: 1, why: 'there is nothing to roll back (hint)' },
  'src/tools/ide/ide-git/0.0.1/client/branches.ts': {
    calls: 2,
    why: 'what a checkout or a deleted branch did (confirmation)',
  },
  'src/tools/ide/ide-git/0.0.1/client/git.ts': {
    calls: 2,
    why: 'what a push did (confirmation), a remote typed in that is refused',
  },
};
/* where toast is made or handed on, which is no notice of its own: an arrow that hands it on has its body in braces
   since the TypeScript guiding principles' ADP-FUNC-015 */
const NOT_CALLS =
  /export function toast|popups\.toast\(\.\.\.|toast\(message: string|=> host\.shell\.toast\(message\)|^\s*host\.shell\.toast\(message\);$/;
const MADE = ['src/core/client/common/popups.ts', 'src/core/client/common/ide/failed.ts'];

const files = (folder: string): string[] =>
  readdirSync(folder).flatMap(name => {
    const path = join(folder, name);
    if (statSync(path).isDirectory()) {
      return name === 'node_modules' || name === 'tests' ? [] : files(path);
    }
    return /\.(ts|tsx)$/.test(name) && !name.includes('.generated.') ? [path] : [];
  });

test('no notice says an error: every toast of the pages is a confirmation, a hint or the refusal of one value typed in', () => {
  const calls: Record<string, number> = {};
  for (const file of files('src')) {
    const path = file.split('\\').join('/');
    if (MADE.includes(path)) {
      continue;
    }
    for (const line of readFileSync(file, 'utf8').split(/\r?\n/)) {
      if (NOT_CALLS.test(line)) {
        continue;
      }
      const found = line.match(/(^|[^\w.])toast\(|\.toast\(/g)?.length ?? 0;
      if (found) {
        calls[path] = (calls[path] ?? 0) + found;
      }
    }
  }
  const listed = Object.fromEntries(Object.entries(KEPT).map(([path, one]) => [path, one.calls]));
  assert.deepEqual(
    calls,
    listed,
    'a toast that says an error goes through failed() (src/core/client/common/ide/failed.ts) or host.problems.failed instead; a confirmation, hint or refusal of one value typed in is listed in KEPT',
  );
});
