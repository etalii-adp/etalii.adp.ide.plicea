/* What is shared as the text of its file (spec 102): the source files, the plain files, the maps, graphs, queries and
   pages of a project in a repository, whose host's page opens many of them as text, and a guest, who works on each in its
   own tool. The host is a page of the program on a clone of an example, the guest the backend of the shared view, and
   what the guest changes is read back from the disk of the host. */
import assert from 'node:assert/strict';
import { appendFile, mkdir, readFile, realpath, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { test } from 'node:test';
import { Refused } from '../../../../../core/storage';
import { GuestCollaboration } from '../../../../../core/storage/collaborate/guest/guest-collaboration';
import { linkOf } from '../../../../../core/storage/collaborate/link';
import { Hostings } from '../client/hostings';
import { sharesPath } from '../client/documents';
import { sharedFormOf, sharedKinds } from '../service/forms';
import { newShortGuid } from '../../../../../core/platform/ids';
import { leading, nth, present } from '../../../../../core/platform/present';
import { commit, realOpened, realUntil as until, Room, write } from '../../../../../../test/support/for-tools';
import { pageOn, shared } from './collaborate-shared';

test('every kind that guests work in is shared', () => {
  const kinds = new Set(sharedKinds());
  for (const kind of [
    ...[
      'ai-prompt-queue',
      'github-spec-kit',
      'source-csharp',
      'source-typescript',
      'source-python',
      'source-rust',
      'source-file',
    ],
    ...['knowledge-wardley-map', 'data-graph-view', 'data-graph-query', 'web-page', 'data-knowledge-graph'],
    ...['application-web', 'application-mobile', 'application-service', 'application-project', 'component-typescript'],
  ]) {
    assert.ok(kinds.has(kind), kind);
    assert.ok(sharedFormOf(kind), kind);
  }
  assert.equal(sharedFormOf('github-spec-kit')?.lookedAt, true);
});

test('a hidden file, one in a hidden folder and one that holds a key are not shared', () => {
  for (const path of ['.env', '.git/config', 'a/.secrets/b.txt', 'server.pem', 'keys/id.key', '.adp']) {
    assert.equal(sharesPath(path), false, path);
  }
  assert.ok(sharesPath('src/readme.txt'));
});

test('a Wardley map of the host is a map for the guest too, and what each changes is kept', async () => {
  const at = await shared('smart-charging-strategy', 'decide');
  const map = await at.item('Charging value chain');
  const file = 'decide/charging-value-chain.owm';
  await until('the map', () => !!at.project.content.doc(map));
  const doc = structuredClone(at.project.content.doc(map)) as {
    components: Array<{ name: string; evolution: number }>;
  };
  const before = JSON.parse(await at.real.onDisk(file)) as typeof doc;
  assert.deepEqual(doc, before);
  nth(doc.components, 1).evolution = 0.123;
  await at.project.content.write(map, doc);
  await at.onDisk(file, now => now.includes('0.123'));
  const now = JSON.parse(await at.real.onDisk(file)) as typeof doc;
  nth(before.components, 1).evolution = 0.123;
  assert.deepEqual(now, before, 'nothing else changed');
  assert.deepEqual(at.refused, []);
});

test('source files and plain files of a folder are read and changed by a guest', async () => {
  const at = await shared('atlas-platform', 'ontology', async real => {
    const folder = join(real.clone.folder, 'ontology');
    await writeFile(join(folder, 'remarks.txt'), 'One line.\n\nAnother line.\n');
    await writeFile(join(folder, '.env'), 'SECRET=1\n');
    await mkdir(join(folder, 'more'), { recursive: true });
    await writeFile(join(folder, 'more', 'notes.csv'), 'a,b\n1,2\n');
    await writeFile(join(folder, '.gitignore'), 'local.txt\n');
    await writeFile(join(folder, 'local.txt'), 'For Dana alone.\n');
    await real.workspace.opened.changed(real.project.info.id, [
      'ontology/remarks.txt',
      'ontology/local.txt',
      'ontology/.env',
      'ontology/more/notes.csv',
    ]);
  });
  const remarks = await at.item('remarks.txt');
  assert.equal(await at.text(remarks, now => now.startsWith('One')), 'One line.\n\nAnother line.\n');
  assert.equal(await at.text(await at.item('more/notes.csv'), now => !!now), 'a,b\n1,2\n');
  assert.ok(![...at.project.solution.all()].some(one => one.name.includes('.env') || one.name === 'local.txt'));
  const version = at.project.content.held(remarks)?.version ?? '';
  await at.project.content.save(remarks, 'One line, longer.\n\nAnother line.\n', version);
  await at.onDisk('ontology/remarks.txt', now => now === 'One line, longer.\n\nAnother line.\n');
  /* what the host types in it reaches the guest */
  await appendFile(join(at.real.clone.folder, 'ontology', 'remarks.txt'), '\nA third.\n');
  await at.real.workspace.opened.changed(at.real.project.info.id, ['ontology/remarks.txt']);
  await at.text(remarks, now => now.endsWith('A third.\n') && now.startsWith('One line, longer.'));
});

test('a knowledge graph is shared with the views and queries under it', async () => {
  const at = await shared('atlas-platform', 'ontology/grid-knowledge-graph');
  const root = await at.real.item('ontology/grid-knowledge-graph');
  const graph = await at.item(root.name);
  await until('the graph', () => !!at.project.content.doc(graph));
  const doc = structuredClone(at.project.content.doc(graph)) as { nodes: Array<{ id: string; name: string }> };
  nth(doc.nodes, 0).name = 'Renamed by Ana';
  await at.project.content.write(graph, doc);
  await at.onDisk('ontology/grid-knowledge-graph/graph.adp', now => now.includes('Renamed by Ana'));
  const query = await at.real.item('ontology/grid-knowledge-graph/large-transformers.gql');
  const hers = await at.item(query.name);
  await until('the query', () => !!at.project.content.doc(hers));
  const asked = structuredClone(at.project.content.doc(hers)) as { text: string };
  asked.text = asked.text.replace('400\n', '500\n');
  await at.project.content.write(hers, asked);
  await at.onDisk('ontology/grid-knowledge-graph/large-transformers.gql', now => now.includes('>= 500'));
});

test('a web page is written to its files from what a guest changed', async () => {
  const at = await shared('atlas-platform', 'portal/pages');
  const real = await at.real.item('portal/pages/my-usage');
  const page = await at.item(real.name);
  await until('the page', () => !!at.project.content.doc(page));
  const doc = structuredClone(at.project.content.doc(page)) as { css: string; sections: unknown[] };
  const html = await at.real.onDisk('portal/pages/my-usage/page.html');
  doc.css += '\n.by-ana { color: teal; }\n';
  await at.project.content.write(page, doc);
  await at.onDisk('portal/pages/my-usage/page.css', now => now.includes('.by-ana'));
  assert.equal(await at.real.onDisk('portal/pages/my-usage/page.html'), html);
});

test('a guest that may only look at a page changes nothing of it', async () => {
  const at = await shared('atlas-platform', 'portal/pages');
  at.guest.access('look');
  const page = await at.item((await at.real.item('portal/pages/my-usage')).name);
  await until('the page', () => !!at.project.content.doc(page));
  await assert.rejects(at.project.content.write(page, at.project.content.doc(page)), Refused);
});

test('a map that is shared by itself is written as the text of its file', async () => {
  const real = await realOpened('smart-charging-strategy');
  const file = 'explore/global-technology-radar.radar';
  const radar = await real.item(file);
  const room = new Room();
  const hostings = new Hostings(pageOn(real.project, room));
  await until('the radar', () => typeof real.project.content.text(radar) === 'string');
  const { link } = await hostings.start(radar, { name: 'Dana', access: 'edit' });
  const parts = linkOf(new URL(link).hash);
  assert.ok(!('wrong' in parts));
  let held: { trends: Array<{ name: string; at: number }> } | undefined;
  const ana = new GuestCollaboration(room.join(), parts.host, sharedFormOf, {
    drawing: (drawing, _identity, form) => void (held = form.docOf(drawing) as typeof held),
  });
  ana.join(parts.link, 'Ana');
  await until('the welcome', () => !!held?.trends.length);
  const was = await real.onDisk(file);
  const doc = structuredClone(held) as NonNullable<typeof held>;
  nth(doc.trends, 0).at = 12.5;
  ana.changed(doc, 'Move');
  await until('the change on disk', async () => (await real.onDisk(file)) !== was);
  const [before, now] = [was.split('\n'), (await real.onDisk(file)).split('\n')];
  assert.equal(before.filter((line, at) => line !== now[at]).length, 1, 'one line changed');
  await hostings.stopAll();
});

test('the canvas of an application, a project, a component and a link is shared, and a Spec Kit is only read', async () => {
  const levels = [
    ['application-web', 'Portal site'],
    ['application-service', 'Dispatch service'],
    ['application-project', 'Planner source'],
    ['component-typescript', 'Outage panel'],
  ] as const;
  const at = await shared('field-service-app', '', async real => {
    for (const [name, called] of levels) {
      await mkdir(join(real.clone.folder, name));
      await writeFile(
        join(real.clone.folder, name, '.adp'),
        `id: ${newShortGuid()}\nname: ${called}\nkind: adp/${name}@0.0.1\n`,
      );
    }
    /* a link shows as what it leads to: here a component of another repository beside this one */
    const beside = join(await realpath(real.clone.folder), '../parts-of-ours');
    await write(beside, { '.adp': `id: ${newShortGuid()}\nname: Parts\nkind: adp/component-typescript@0.0.1\n` });
    commit(beside);
    const link = join(real.clone.folder, 'components/design-system/.adp');
    const said = await readFile(link, 'utf8');
    await writeFile(link, `${said.slice(0, said.indexOf('link:'))}link:\n  repository: "../parts-of-ours"\n`);
    await real.workspace.opened.changed(real.project.info.id, [
      ...levels.map(([name]) => `${name}/.adp`),
      'components/design-system/.adp',
    ]);
  });
  for (const found of [
    ...levels,
    ['application-mobile', 'Technician app'],
    ['component-typescript', 'Design system'],
  ]) {
    const [kind, name] = leading(found, 2);
    const level = await at.item(name);
    assert.equal(level.kind, kind);
    await until(`the canvas of ${name}`, async () => {
      await at.project.levels
        .addNote(level, { x: 0, y: 0, width: 100, height: 60 }, 'yellow', `On ${name}`)
        .catch(() => undefined);
      return at.drawn.some(one => one.startsWith(`${kind} `) && one.includes(`On ${name}`));
    });
  }
  const kit = await at.item((await at.real.item('spec-kit.speckit.yaml')).name);
  const read = await at.text(kit, now => !!now);
  await until('the kit is told as only read', () => !!at.project.content.held(kit)?.readOnly);
  await assert.rejects(at.project.content.write(kit, read), Refused);
  /* a page that sends a change all the same is refused by the host */
  const form = present(sharedFormOf('github-spec-kit'), 'the form of a Spec Kit');
  const doc = form.pageDoc(read);
  assert.ok(!('error' in doc));
  at.ana.changed({ ...(doc.doc as object), text: 'changed' }, 'Change', kit.id);
  await until('the refusal', () => at.refused.length > 0);
});
