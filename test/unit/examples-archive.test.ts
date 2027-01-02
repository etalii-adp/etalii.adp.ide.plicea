/* The example archive (etalii.adp spec 109, T023, research R7): the examples made a repository from examples/ and
   examples/history.yaml, twice, give the same commit ids and the same bytes; written out of the archive onto disk,
   git itself reads the repository and its remote and finds the log, the branches, the tag, what is ahead and behind
   and what is not committed yet as the history says them; and each rule of the history is held. */
// tag: real git
import assert from 'node:assert/strict';
import { isUtf8 } from 'node:buffer';
import { execFileSync } from 'node:child_process';
import * as fs from 'node:fs';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { ownFiles } from '../../scripts/own-files.mjs';
import { memoryFs } from '../../src/core/client/worker/memory-fs';
import type { RunnerFs } from '../../src/core/git/browser/file-system';
import { pack, unpack } from '../../src/core/service/examples-archive';
import {
  historyMade,
  makeExamples,
  readHistory,
  REMOTES,
  REPOSITORY,
  SOURCE,
  type History,
} from '../../src/core/service/examples-history';
import { exampleCopy, exampleOffers, examplesInArchive, useExamples } from '../../src/core/service/workspace/examples';
import { nth, present } from '../../src/core/platform/present';
import { installLocks } from './locks';

process.env.TZ = 'UTC';
installLocks();
const top = mkdtempSync(join(tmpdir(), 'examples-archive-'));
after(() => {
  rmSync(top, { recursive: true, force: true });
});
const plain = (dir: string, ...args: string[]): string =>
  execFileSync('git', args, { cwd: dir, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trimEnd();

const schema = JSON.parse(readFileSync('examples/history.schema.json', 'utf8')) as object;
const history = (): History => readHistory(readFileSync('examples/history.yaml', 'utf8'), schema);
/* the files of the examples; what is said around them (source/) is given too, and is no example */
const given = new Map<string, Uint8Array>();
for (const path of await ownFiles('examples')) {
  given.set(path, new Uint8Array(readFileSync(join('examples', path))));
}
const files = new Map([...given].filter(([path]) => !path.startsWith(SOURCE + '/')));

async function archive(): Promise<{ bytes: Uint8Array; ids: Record<string, string> }> {
  const memory = memoryFs() as RunnerFs;
  const ids = await makeExamples(memory, history(), given);
  return { bytes: await pack(memory, [REPOSITORY, REMOTES]), ids };
}
const first = await archive();

test('two makings give the same commit ids and the same bytes', async () => {
  const second = await archive();
  assert.deepEqual(second.ids, first.ids);
  assert.ok(Buffer.from(second.bytes).equals(Buffer.from(first.bytes)));
});

test('git reads what the archive holds as the history says it', async () => {
  const written = await unpack(first.bytes, {
    promises: {
      ...fs.promises,
      mkdir: (path: string, options?: fs.MakeDirectoryOptions) => fs.promises.mkdir(join(top, path), options),
      writeFile: (path: string, data: Uint8Array) => fs.promises.writeFile(join(top, path), data),
    },
  });
  assert.ok(written > files.size);
  const [repo, remote] = [join(top, REPOSITORY), join(top, REMOTES, 'atlas-platform.git')];
  const { ids } = first;
  assert.equal(plain(repo, 'fsck', '--strict', '--no-dangling'), '');
  assert.equal(plain(remote, 'fsck', '--strict', '--no-dangling'), '');

  /* every file of the examples is there as it is under examples/, and nothing of what is said around them */
  for (const [path, bytes] of files) {
    assert.ok(Buffer.from(bytes).equals(readFileSync(join(repo, 'examples', path))), path);
  }
  assert.ok(given.size > files.size, 'nothing is said around the examples');
  assert.ok(!fs.existsSync(join(repo, 'examples', SOURCE)), 'the archive holds examples/source/');

  /* the branches, the tag, ahead and behind */
  assert.equal(plain(repo, 'rev-parse', '--abbrev-ref', 'HEAD'), 'develop');
  assert.equal(plain(repo, 'rev-parse', 'HEAD'), ids['dedupe-step']);
  assert.equal(plain(repo, 'rev-parse', '--abbrev-ref', 'develop@{upstream}'), 'origin/develop');
  assert.equal(plain(repo, 'rev-list', '--left-right', '--count', 'develop...origin/develop'), '1\t3');
  assert.deepEqual(plain(repo, 'for-each-ref', '--format=%(refname) %(objectname)').split('\n'), [
    `refs/heads/develop ${ids['dedupe-step']}`,
    `refs/heads/features/load-forecast ${ids['load-forecast']}`,
    `refs/remotes/origin/develop ${ids['merge-outage-map']}`,
    `refs/remotes/origin/features/outage-map ${ids['outage-table']}`,
    `refs/tags/v0.8.0 ${ids['release-0.8.0']}`,
  ]);
  assert.deepEqual(plain(remote, 'for-each-ref', '--format=%(refname) %(objectname)').split('\n'), [
    `refs/heads/develop ${ids['merge-outage-map']}`,
    `refs/heads/features/outage-map ${ids['outage-table']}`,
    `refs/tags/v0.8.0 ${ids['release-0.8.0']}`,
  ]);

  /* the log: who, when and what, the newest first */
  const at = (when: string): number => Date.parse(when) / 1000;
  assert.deepEqual(plain(repo, 'log', '--format=%an|%at|%s', '-3', 'develop').split('\n'), [
    `Sam Rivera|${at('2026-11-27T10:42:00Z')}|Add dedupe step to the meter readings pipeline`,
    `Jonas Weber|${at('2026-11-26T17:20:00Z')}|Pin Identity and access to develop for the access review`,
    `Mei Tanaka|${at('2026-11-26T11:31:00Z')}|Add ontology conformance procedure`,
  ]);
  assert.equal(plain(repo, 'rev-list', '--count', '--all'), String(history().commits.length));
  assert.deepEqual(
    plain(
      repo,
      'show',
      '--format=',
      '--name-only',
      present(ids['weather-enrichment'], "ids['weather-enrichment']"),
    ).split('\n'),
    [
      'examples/atlas-platform/ingestion/pipelines/weather-enrichment/.adp',
      'examples/atlas-platform/ingestion/pipelines/weather-enrichment/mapping.yaml',
      'examples/atlas-platform/ingestion/pipelines/weather-enrichment/pipeline.did',
      'examples/atlas-platform/ingestion/pipelines/weather-enrichment/transform.sql',
      'examples/atlas-platform/ingestion/sources/weather-feed.source.yaml',
    ],
  );

  /* what is not committed yet */
  assert.deepEqual(plain(repo, 'status', '--porcelain').split('\n'), [
    ' M examples/atlas-platform/ingestion/pipelines/.adp',
    ' M examples/atlas-platform/ingestion/pipelines/meter-readings-to-bronze/pipeline.did',
    ' M examples/atlas-platform/ingestion/pipelines/meter-readings-to-bronze/transform.sql',
    ' M examples/atlas-platform/ingestion/sources/smart-meter-readings.source.yaml',
    ' M examples/atlas-platform/ontology/asset-model/model.did',
    '?? examples/atlas-platform/ontology/vocabularies/tariff-classes.skos.ttl',
    '?? examples/atlas-platform/portal/pages/outage-map/',
  ]);
  assert.equal(
    plain(repo, 'diff', '--unified=0', '--', 'examples/atlas-platform/ingestion/sources')
      .split('\n')
      .slice(-2)
      .join('\n'),
    '-      - [Schedule, text, "Every 30 minutes"]\n+      - [Schedule, text, "Every 15 minutes"]',
  );

  /* the remote's commits come in without a conflict, over what is not committed */
  plain(
    repo,
    '-c',
    'user.name=A Visitor',
    '-c',
    'user.email=visitor@example.test',
    'merge',
    '--quiet',
    'origin/develop',
  );
  assert.equal(plain(repo, 'rev-list', '--left-right', '--count', 'develop...origin/develop'), '2\t0');
  assert.match(
    readFileSync(join(repo, 'examples/atlas-platform/documentation/runbooks/portal-outage.md'), 'utf8'),
    /Grid topology ontology: check/,
  );
});

test('each rule of the history is held', () => {
  const refused = (change: (history: History) => void, why: RegExp): void => {
    const changed = history();
    change(changed);
    assert.throws(() => historyMade(changed, files), why);
  };
  const commit = (h: History, id: string): History['commits'][number] =>
    present(
      h.commits.find(one => one.id === id),
      'h.commits.find(one => one.id === id)',
    );
  refused(
    h =>
      present(commit(h, 'asset-hierarchy').brings, "commit(h, 'asset-hierarchy').brings").push(
        'atlas-platform/nothing-here',
      ),
    /is no file or folder/,
  );
  refused(
    h =>
      present(commit(h, 'asset-hierarchy').brings, "commit(h, 'asset-hierarchy').brings").push(
        'atlas-platform/components/design-system',
      ),
    /is brought by/,
  );
  refused(h => (commit(h, 'release-pipelines').brings = ['atlas-platform']), /no commit brings /);
  refused(
    h =>
      present(commit(h, 'asset-hierarchy').brings, "commit(h, 'asset-hierarchy').brings").push(
        'atlas-platform/portal/pages/outage-map',
      ),
    /nothing is committed/,
  );
  refused(h => (commit(h, 'asset-hierarchy').parents = ['dedupe-step']), /not a commit before it/);
  refused(h => (commit(h, 'asset-hierarchy').author = 'Nobody'), /not among the people/);
  refused(h => (commit(h, 'asset-hierarchy').daysAgo = 20), /is made before/);
  refused(h => delete commit(h, 'dedupe-step').only, /by the branches, and says otherwise/);
  refused(h => delete commit(h, 'outage-table').only, /appends to .* and is not only on the remote/);
  refused(
    h => (commit(h, 'outage-map-page').brings = ['atlas-platform/documentation/runbooks']),
    /only on the remote and brings/,
  );
  refused(
    h =>
      (nth(present(commit(h, 'outage-table').appends, "commit(h, 'outage-table').appends"), 0).path =
        'atlas-platform/documentation/architecture-overview.md'),
    /appended to twice/,
  );
  refused(
    h =>
      (nth(present(commit(h, 'outage-table').appends, "commit(h, 'outage-table').appends"), 0).path =
        'atlas-platform/portal/pages/outage-map/page.html'),
    /which no commit before it brings/,
  );
  refused(h => delete commit(h, 'dedupe-step').branch, /no commit is on the branch develop/);
  refused(h => delete commit(h, 'merge-outage-map').remoteBranch, /no branch develop to follow/);
  refused(h => (commit(h, 'asset-hierarchy').tag = 'v0.8.0'), /the tag v0.8.0 is at/);
  refused(h => h.changed.push({ path: 'atlas-platform/nothing-here', added: true }), /is no file or folder/);
  refused(
    h => h.changed.push({ path: 'atlas-platform/documentation/onboarding-guide.md', line: 'no such line' }),
    /0 times/,
  );
  refused(h => h.changed.push({ path: 'atlas-platform/ontology/asset-model/model.did', line: '{' }), /changed twice/);
  assert.throws(() => readHistory('date: yesterday\n', schema), /history\.yaml: /);
});

test('made on a disk, as the build makes it, the archive has the same bytes', async () => {
  const disk = join(top, 'made');
  const ids = await makeExamples(fs, history(), files, disk);
  assert.deepEqual(ids, first.ids);
  assert.ok(Buffer.from(await pack(fs as RunnerFs, [REPOSITORY, REMOTES], disk)).equals(Buffer.from(first.bytes)));
});

test('an archive that is cut short is refused', async () => {
  const memory = memoryFs() as RunnerFs;
  await assert.rejects(unpack(first.bytes.subarray(0, first.bytes.length - 1), memory), /cannot be read/);
  await assert.rejects(unpack(new Uint8Array(3), memory), /cannot be read/);
});

test('the New Project wizard’s examples are the working tree the archive holds', async () => {
  const read = await examplesInArchive(first.bytes, `${REPOSITORY}/examples`)();
  assert.deepEqual([...read.keys()].sort(), [...files.keys()].sort());
  for (const [path, bytes] of files) {
    assert.ok(Buffer.from(bytes).equals(Buffer.from(present(read.get(path), 'read.get(path)'))), path);
  }
  useExamples(examplesInArchive(first.bytes, `${REPOSITORY}/examples`));
  after(() => {
    useExamples(() => Promise.resolve(files));
  });
  const offers = await exampleOffers();
  assert.deepEqual(
    offers.map(offer => [offer.id, offer.name, offer.branch]),
    [
      ['atlas', 'Atlas Platform', 'develop'],
      ['knowledge', 'Smart Charging Strategy', 'main'],
      ['field-service', 'Field Service App', 'main'],
      ['orchestral', 'Orchestral Scores', 'main'],
      ['ai-wave', 'The AI wave', 'main'],
      ['ai-act', 'AI Act check', 'main'],
      ['one-ocean', 'One ocean', 'main'],
      ['future-generations', 'Future generations', 'main'],
      ['litter-in-deventer', 'Litter in Deventer', 'main'],
      ['shared-wheels', 'Shared wheels', 'main'],
      ['still-stuck', 'Still stuck', 'main'],
      ['everyone-is-right', 'Everyone is right', 'main'],
      ['one-substation', 'One substation', 'main'],
      ['the-red-curtain', 'The red curtain', 'main'],
      ['do-not-touch', 'Do not touch', 'main'],
      ['just-one-wall', 'Just one wall', 'main'],
      ['busy-doing-nothing', 'Busy doing nothing', 'main'],
      ['the-missing-tool', 'The missing tool', 'main'],
      ['look-again', 'Look again', 'main'],
      ['repair-cafe', 'Repair café', 'main'],
      ['turn-it-down', 'Turn it down', 'main'],
      ['where-was-it', 'Where was it', 'main'],
      ['not-the-phone', 'Not the phone', 'main'],
      ['four-years-left', 'Four years left', 'main'],
      ['who-lights-the-fuse', 'Who lights the fuse', 'main'],
      ['partner-or-parasite', 'Partner or parasite', 'main'],
      ['best-year-ever', 'Best year ever', 'main'],
      ['laugh-then-think', 'Laugh, then think', 'main'],
      ['one-small-box', 'One small box', 'main'],
      ['walls-that-talk', 'Walls that talk', 'main'],
      ['why-so-late', 'Why so late', 'main'],
      ['which-new-year', 'Which new year', 'main'],
      ['can-we-still-code', 'Can we still code', 'main'],
      ['why-still-meat', 'Why still meat', 'main'],
      ['who-is-mia', 'Who is Mia', 'main'],
      ['i-earned-this-face', 'I earned this face', 'main'],
    ],
  );
  assert.ok(offers.every(offer => offer.about && offer.icon && offer.parts.length && offer.summary));
  /* a copy of an example that links folders beside it holds them, and its links lead to where the copy has them */
  const atlas = await exampleCopy('atlas', 'Our Platform', 'work');
  assert.equal(atlas.root, 'our-platform');
  assert.equal(atlas.branch, 'develop');
  assert.match(String(atlas.files.get('our-platform/.adp')), /name: "?Our Platform"?/);
  assert.ok([...atlas.files.keys()].some(path => path.startsWith('components/')));
  assert.ok(![...atlas.files.keys()].some(path => path.startsWith('smart-charging-strategy/')));
  assert.ok(![...atlas.files.keys()].some(path => path.startsWith('field-service-app/')));
  /* what is no text, as the PDF file of the Atlas Platform, is copied to the byte: read as text and written again its
     pages were blank (Peter, 2026-12-22) */
  for (const [path, bytes] of files) {
    const copied = atlas.files.get(path.replace(/^atlas-platform\//, 'our-platform/'));
    if (copied !== undefined && !isUtf8(bytes)) {
      assert.ok(Buffer.from(copied).equals(Buffer.from(bytes)), path);
    }
  }
  assert.ok(atlas.files.get('our-platform/documentation/data-quality-policy.pdf') instanceof Uint8Array);
  const linked = [...atlas.files].filter(
    ([path, text]) => path.endsWith('/.adp') && typeof text === 'string' && /repository: "?\.\"?/.test(text),
  );
  assert.ok(linked.length > 0);
  /* made in a repository that is there already, the applications are in that one too, as the components are */
  assert.deepEqual(atlas.beside, []);
  for (const [path, text] of linked) {
    assert.match(
      String(text),
      path.includes('/applications/') ? /root: "?work\/[a-z-]+"?\n/ : /root: "?work\/components\//,
      path,
    );
  }
  /* made by itself, it has each application as a repository beside it, whose folder the caller names, and links to it by
     the way there */
  const alone = await exampleCopy('atlas', 'Our Platform', '', folder => Promise.resolve(folder + '-2'));
  assert.deepEqual(alone.beside.map(one => one.folder).sort(), [
    'grid-loss-explorer-2',
    'grid-operator-console-2',
    'load-forecast-studio-2',
    'outage-dashboard-2',
    'reading-collector-2',
    'smart-meter-hub-2',
  ]);
  const hub = present(
    alone.beside.find(one => one.folder === 'smart-meter-hub-2'),
    'the smart meter hub',
  );
  assert.ok(hub.files.has('.adp') && hub.files.has('.gitignore') && hub.files.has('crates/.adp'));
  assert.ok(![...alone.files.keys()].some(path => path.startsWith('smart-meter-hub/')));
  const toHub = String(alone.files.get('our-platform/applications/smart-meter-hub/.adp'));
  assert.match(toHub, /repository: "?\.\.\/smart-meter-hub-2"?/);
  assert.doesNotMatch(toHub, /\b(root|ref):/);
  /* one without such links is the folder itself */
  const knowledge = await exampleCopy('knowledge', 'Charging', '');
  assert.equal(knowledge.root, '');
  assert.ok(knowledge.files.has('.adp'));
  assert.ok([...knowledge.files.keys()].every(path => !path.startsWith('smart-charging-strategy/')));
  /* the field service app links the components the Atlas Platform links too, and is copied with them */
  const field = await exampleCopy('field-service', 'Our Field App', '');
  assert.equal(field.root, 'our-field-app');
  assert.equal(field.branch, 'main');
  assert.ok([...field.files.keys()].some(path => path.startsWith('components/design-system/')));
  assert.ok(![...field.files.keys()].some(path => path.startsWith('atlas-platform/')));
  await assert.rejects(exampleCopy('nothing', 'A name', ''), /not here/);
});
