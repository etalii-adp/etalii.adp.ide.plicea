/* What the checks of the host's project found, as the guests of a collaboration are told it (etalii.adp spec 124,
   FR-021): of the items it shares and of no other, each change of it, no path outside a shared item, and nothing that
   is no list of findings; and a guest's page has it where every page has what was found, in its Status. */
import '../support/with-test-tools';
import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { Storage, type Item } from '../../src/core/storage';
import type { ItemChecked, Problem } from '../../src/core/storage/views';
import {
  findingsOf,
  LONGEST_FINDING,
  MOST_FINDINGS,
  type SharedFindings,
} from '../../src/core/storage/collaborate/findings';
import { GuestCollaboration } from '../../src/core/storage/collaborate/guest/guest-collaboration';
import { HostCollaboration } from '../../src/core/storage/collaborate/host/host-collaboration';
import { hostMessage, type SharedItem } from '../../src/core/storage/collaborate/protocol';
import { ScopeGuestBackend } from '../../src/core/service/backends/guest/scope';
import { Room, settle } from './collaborate-wires';
import { guestServer } from './example-server';
import { soon } from './support';
import { standIn } from '../support/stand-in';
import { leading, nth } from '../../src/core/platform/present';

const [ROOT, AREA, OTHER] = leading(
  ['root', 'area', 'othr'].map(name => name + '0'.repeat(21)),
  3,
);
const itemOf = (id: string): Item => ({ id, name: id, kind: 'structure-area', parent: null });
const problem = (id: string, message: string, more: Partial<Problem> = {}): Problem => ({
  severity: 'error',
  message,
  item: itemOf(id),
  paths: [],
  disables: false,
  ...more,
});
const checked: ItemChecked = { state: 'checked', errors: 1, warnings: 0, missing: ['react'], by: 'TypeScript 6.0.3' };
const folderOf = (item: Item): string => (item.id === AREA ? 'work/map' : 'work/secret');
const told = (problems: readonly Problem[], checks: readonly string[] = []): SharedFindings =>
  findingsOf([itemOf(AREA)], { problems, checked: item => (checks.includes(item.id) ? checked : undefined) }, folderOf);

test('what is found is told of a shared item alone, with a file of its own folder and no other path', () => {
  const found = told(
    [
      problem(AREA, 'work/map/src/a.ts does not fit work/secret/b.ts', {
        paths: ['work/map/src/a.ts', 'work/secret/b.ts'],
        line: 3,
        column: 5,
        toolCode: 'TS2322',
        action: { label: 'Open', path: 'work/map/src/a.ts' },
      }),
      problem(AREA, 'It is elsewhere', { severity: 'warning', paths: ['work/mapped/c.ts'], foundBy: 'HTML' }),
      problem(OTHER, 'Nobody is to know'),
    ],
    [AREA, OTHER],
  );
  assert.deepEqual(found, {
    findings: [
      {
        item: AREA,
        severity: 'error',
        message: 'a.ts does not fit b.ts',
        file: 'src/a.ts',
        line: 3,
        column: 5,
        code: 'TS2322',
      },
      /* who found it, where a language service did (etalii.adp spec 126, FR-044) */
      { item: AREA, severity: 'warning', message: 'It is elsewhere', by: 'HTML' },
    ],
    checks: [{ item: AREA, ...checked }],
  });
  assert.ok(hostMessage({ v: 1, t: 'findings', ...found }));
  /* more than a message holds is left out, and so is the end of a text that is too long */
  const many = told(Array.from({ length: MOST_FINDINGS + 5 }, () => problem(AREA, 'é'.repeat(LONGEST_FINDING * 2))));
  assert.deepEqual([many.findings.length, nth(many.findings, 0).message.length], [MOST_FINDINGS, LONGEST_FINDING]);
  assert.ok(hostMessage({ v: 1, t: 'findings', ...many }), 'the most that is told is no message');
});

test('what the check of a component found in a file is told of the component, and what is wrong with a file of an area is not', () => {
  const inFile = problem('file', 'Wrong', { paths: ['work/map/src/a.ts'] });
  const under = { ...inFile, item: standIn<Item>({ ...inFile.item, parent: itemOf(AREA) }) };
  assert.deepEqual(told([under], [AREA]).findings, [
    { item: AREA, severity: 'error', message: 'Wrong', file: 'src/a.ts' },
  ]);
  assert.deepEqual(told([under]).findings, []);
});

test('a message that is no list of findings is refused', () => {
  const good = told([problem(AREA, 'Wrong')], [AREA]);
  const [finding] = good.findings;
  const [check] = good.checks;
  for (const bad of [
    { findings: 'Wrong', checks: [] },
    { findings: [{ ...finding, severity: 'fatal' }], checks: [] },
    { findings: [{ ...finding, path: 'work/map' }], checks: [] },
    { findings: [{ ...finding, line: -1 }], checks: [] },
    { findings: [], checks: [{ ...check, state: 'busy' }] },
    { findings: [] },
  ]) {
    assert.equal(hostMessage({ v: 1, t: 'findings', ...bad }), undefined, JSON.stringify(bad));
  }
});

const ITEMS: SharedItem[] = [
  { id: ROOT, parent: '', name: 'Atlas Platform', kind: 'structure-solution', open: false },
  { id: AREA, parent: ROOT, name: 'Ingestion', kind: 'structure-area', open: true },
];

test('a guest is told what was found once it is welcomed, and again whenever it is another', async () => {
  const room = new Room();
  let found = told([problem(AREA, 'Wrong')]);
  const host = HostCollaboration.open(
    room.join(),
    { scope: { items: () => ITEMS, doc: () => undefined }, trail: () => [], findings: () => found },
    'Peter',
  );
  await host.ready;
  const heard: SharedFindings[] = [];
  const guest = new GuestCollaboration(room.join(), host.hostKey, () => undefined, {
    findings: one => void heard.push(one),
  });
  guest.join(host.addLink('look').code, 'Ana');
  await settle();
  assert.deepEqual(
    heard.map(one => one.findings.map(finding => finding.message)),
    [['Wrong']],
  );
  host.findingsNow();
  host.findingsNow();
  await settle();
  const before = heard.length;
  found = told([]);
  host.findingsNow();
  host.findingsNow();
  await settle();
  assert.deepEqual([heard.length, heard.at(-1)?.findings], [before + 1, []]);
  await host.stop();
});

const workers: Array<Awaited<ReturnType<typeof guestServer>>> = [];
after(async () => {
  for (const worker of workers) {
    await worker.close();
  }
});

test('the page of a guest lists what the host found, and how far each check is', async () => {
  const worker = await guestServer();
  workers.push(worker);
  const backend = new ScopeGuestBackend(ITEMS, { changed: () => undefined, undo: () => undefined }, worker.server);
  backend.findings(told([problem(AREA, 'Wrong', { paths: ['work/map/a.ts'], line: 2 })], [AREA]));
  const storage = new Storage(backend);
  await Promise.all([storage.catalogue.load(), storage.identity.load(), storage.projects.load()]);
  const project = await storage.open(backend.projectId);
  const [area] = leading(await project.solution.reveal([AREA]), 1);
  const now = () => project.status.problems.map(one => [one.item.id, one.message, one.paths.join(), one.line]);
  const until = async (count: number): Promise<void> => {
    for (let tries = 0; tries < 600 && now().length !== count; tries++) {
      await soon();
    }
  };
  await until(1);
  assert.deepEqual(now(), [[AREA, 'Wrong', 'a.ts', 2]]);
  assert.deepEqual(project.status.checked(area), checked);
  backend.findings(told([]));
  await until(0);
  assert.deepEqual([now(), project.status.checked(area)], [[], undefined]);
});
