/* Every test of Plicea, by the part of the Build workflow that runs it (.github/workflows/build.yml, plicea (<part>)).
   This is the one list of them: npm test, the workflow and the measure of coverage all read it (test/part.mjs,
   test/coverage/run.mjs), and test/unit/test-parts.test.ts refuses a test script of test/e2e/ or test/safety/ that
   no part names, since a test that is in no part is run by nobody.

   A test is the path of its script, or { run, args, env } where it takes more. The parts run at once in the merge
   queue, each on a runner of its own, so a new browser test goes to the part that is shortest, which is one of the
   pages parts; the unit part gets nothing more: it is the longest, and the browser tests that ran after its own made
   it 35 minutes (26 December 2026). */

/* how many runners walk the pages at once (E2E_SHARD of test/e2e/run.mjs) */
const SHARDS = 4;
const WALKS = 'test/e2e/run.mjs';
/* The tests of the online version on a clone run on the published build only, which is what plicea.net serves, so the
   walks of the Build leave them out; npm test, which has one build, runs them with the walks. */
const ONLINE_CLONE = 'online clone:';
const walks = shard => ({ run: WALKS, env: { E2E_SHARD: `${shard}/${SHARDS}` }, leavesOut: ONLINE_CLONE });

export const PARTS = {
  /* the unit tests but those of real git, which pages 2 runs, the merge of two clones, and the looks of the table and
     the web pages against their record. On a pull request, which runs no other part, the workflow runs the chosen unit
     tests of both sets here instead. */
  unit: [
    { run: 'test/unit/run.mjs', args: ['--fast'] },
    'test/merge/two-clones.mjs',
    'test/e2e/dropdown-look.mjs',
    'test/e2e/tab-count-look.mjs',
    'test/e2e/spec-kit-look.mjs',
    'test/e2e/table-look.mjs',
    'test/e2e/page-look.mjs',
    'test/e2e/code-designers-look.mjs',
  ],
  /* the tests on the program as a person starts it: the safety probe, signing in, a person's own settings and
     projects, the search for a password anywhere, and the first tools on a clone */
  'program 1': [
    'test/safety/probe.mjs',
    'test/e2e/set-up.mjs',
    'test/e2e/admin.mjs',
    'test/e2e/sign-in.mjs',
    'test/e2e/start.mjs',
    'test/e2e/own.mjs',
    'test/safety/find-passwords.mjs',
    'test/safety/admin-secrets.mjs',
    'test/e2e/clone.mjs',
    'test/e2e/links.mjs',
    'test/e2e/errors.mjs',
    'test/e2e/write.mjs',
    'test/e2e/text-harm.mjs',
    'test/e2e/text-large.mjs',
    'test/e2e/typescript-component.mjs',
    'test/e2e/component-build.mjs',
    'test/e2e/problems-collaborate.mjs',
    'test/e2e/language-collaborate.mjs',
  ],
  /* the maps, the tables and the remotes, and two people in one document of each diagram */
  'program 2': [
    'test/e2e/maps.mjs',
    'test/e2e/maps-same.mjs',
    'test/e2e/nvg.mjs',
    'test/e2e/claude-project.mjs',
    'test/e2e/tables.mjs',
    'test/safety/collaborate-guest.mjs',
    'test/e2e/pages.mjs',
    'test/e2e/remotes.mjs',
    'test/e2e/applications.mjs',
    'test/e2e/collaborate.mjs',
    'test/e2e/mind-map-collaborate.mjs',
    'test/e2e/cascading-collaborate.mjs',
    'test/e2e/tension-graph.mjs',
    'test/e2e/calendar.mjs',
    'test/e2e/values-compass.mjs',
    'test/e2e/path-dependence.mjs',
    'test/e2e/socio-technical-configuration.mjs',
    'test/e2e/target-audience-personas.mjs',
    'test/e2e/kanban-board.mjs',
    'test/e2e/sdg-evaluation.mjs',
    'test/e2e/causal-loop-collaborate.mjs',
    'test/e2e/table-collaborate.mjs',
    'test/e2e/hierarchy-collaborate.mjs',
    'test/e2e/map-collaborate.mjs',
    'test/e2e/text-collaborate.mjs',
    'test/e2e/scenes.mjs',
    'test/e2e/bim-model.mjs',
    'test/e2e/github-actions.mjs',
    'test/e2e/tool-worker.mjs',
  ],
  /* the tools that run programs of the computer: debugging, git, the code designers and the languages */
  'program 3': [
    'test/e2e/debug-node.mjs',
    'test/e2e/scribbles.mjs',
    'test/e2e/git.mjs',
    'test/e2e/prompt-queue-large.mjs',
    'test/e2e/spec-kit-collaborate.mjs',
    'test/e2e/tool-versions.mjs',
    'test/e2e/check-stopped.mjs',
    'test/e2e/generic-designers.mjs',
    'test/e2e/program-settings.mjs',
    'test/e2e/net-packages.mjs',
    'test/e2e/net-analysis.mjs',
    'test/e2e/net-structure.mjs',
    'test/e2e/code-structure.mjs',
    'test/e2e/code-tests.mjs',
    'test/e2e/dependencies.mjs',
    'test/e2e/git-history.mjs',
    'test/e2e/network-clients.mjs',
    'test/e2e/snmp.mjs',
    'test/e2e/tool-builder.mjs',
    'test/e2e/language-python.mjs',
    'test/e2e/language-adp.mjs',
    'test/e2e/language-data.mjs',
    'test/e2e/language-queries.mjs',
    'test/e2e/language-code.mjs',
    'test/e2e/language-adp-specifications.mjs',
    'test/e2e/language-atd.mjs',
    'test/e2e/language-colors.mjs',
  ],
  /* The walks of the pages on every backend, and the rest of test/e2e/run.mjs, in four parts; the walks on the
     browser, the wire and a WebSocket only where they can find something (E2E_SKIP_WALKS of the workflow). After them,
     in part 1 the menus, the dialogs, the settings and the prompt queue, */
  'pages 1': [
    walks(1),
    'test/e2e/about.mjs',
    'test/e2e/save-as.mjs',
    'test/e2e/file-menus.mjs',
    'test/e2e/reorder.mjs',
    'test/e2e/behavior-drop.mjs',
    'test/e2e/notes.mjs',
    'test/e2e/accepts.mjs',
    'test/e2e/prompt-queue.mjs',
    'test/e2e/prompt-queue-collaborate.mjs',
    'test/e2e/settings-size.mjs',
    'test/e2e/tools-view.mjs',
    'test/e2e/canvas-gestures.mjs',
    'test/e2e/shortcuts.mjs',
    'test/e2e/splits.mjs',
  ],
  /* in part 2 two people in one file of another program, the tabs and the unit tests of real git, */
  'pages 2': [
    walks(2),
    'test/e2e/files-collaborate.mjs',
    'test/e2e/placed-diagrams-collaborate.mjs',
    'test/e2e/spec-kit.mjs',
    'test/e2e/tab-overflow.mjs',
    'test/e2e/switcher.mjs',
    'test/e2e/draw-guard.mjs',
    { run: 'test/unit/run.mjs', args: ['--slow'] },
  ],
  /* in part 3 the documents of text and pictures, the notebook, the reports and the agent as a document, */
  'pages 3': [
    walks(3),
    'test/e2e/markdown.mjs',
    'test/e2e/html.mjs',
    'test/e2e/pdf.mjs',
    'test/e2e/image.mjs',
    'test/e2e/svg.mjs',
    'test/e2e/reports.mjs',
    'test/e2e/notebook.mjs',
    'test/e2e/causal-loop-visualize.mjs',
    'test/e2e/agent-document.mjs',
  ],
  /* and in part 4 the published online version on a clone against a stand-in of GitHub behind the relay's code
     (etalii.adp spec 105): the published build, which carries no example, and the tests of the online version on it.
     The published build takes the place of the one every other test runs on, so this stays the end of the part. */
  'pages 4': [
    walks(4),
    { run: 'scripts/build.mjs', env: { PLICEA_PUBLISH: '1' }, published: true },
    { run: WALKS, args: [ONLINE_CLONE], published: true },
  ],
};

/* Scripts of test/e2e/ that are run by hand and are in no part, with the reason. */
export const BY_HAND = {
  'test/e2e/debug.mjs': 'needs the .NET SDK and netcoredbg on the computer',
  'test/e2e/python.mjs': 'installs from pypi.org',
  'test/e2e/many-files.mjs': 'the job plicea-large runs it, where what it measures changed (npm run test:large)',
  'test/e2e/record.mjs': 'writes the trace of a walk',
  'test/e2e/diff.mjs': 'compares two traces',
};

const whole = test => (typeof test === 'string' ? { run: test } : test);
const command = ({ run, args = [] }, env = {}) => ({ run, args, env });

/* what a part runs in the Build workflow, in order: each is { run, args, env } */
export function testsOfPart(part) {
  const tests = PARTS[part];
  if (!tests) {
    throw new Error(`There is no part "${part}"; the parts are ${Object.keys(PARTS).join(', ')}`);
  }
  return tests.map(whole).map(test =>
    command(test, {
      ...test.env,
      ...(test.leavesOut ? { E2E_SKIP: test.leavesOut + (process.env.E2E_SKIP_WALKS ?? '') } : {}),
    }),
  );
}

/* every test once, on the one build a computer has (npm test): the parts in order, without the published build */
export function everyTest() {
  return Object.values(PARTS)
    .flat()
    .map(whole)
    .filter(test => !test.published)
    .map(test => command(test, test.env));
}

/* every script the parts name */
export const scriptsOfParts = () => [
  ...new Set(
    Object.values(PARTS)
      .flat()
      .map(test => whole(test).run),
  ),
];
