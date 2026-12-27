/* The contract of the hierarchy, as every backend has to answer it (research R5, R20): the program from a folder
   on disk, on a clone and on the examples. A backend is handed in as a subject: a connection with the
   Atlas example open, and a way for somebody else to give an item another name. What the two cannot have in common is
   in the tests of each. */
import { leading, nth, present } from '../../../src/core/platform/present';
import assert from 'node:assert/strict';
import type { Backend } from '../../../src/core/storage/backend';
import {
  Solution,
  type Children,
  type Item as Sent,
  type SolutionChanges,
} from '../../../src/core/storage/gen/adp/storage/v1/solution_pb';

/* what a backend has to answer, in words, and the check that it does: a file of tests makes a test of each */
export type Expectation = readonly [says: string, check: () => Promise<void>];

export interface Subject {
  /* a connection that has the project open */
  call: Backend['call'];
  projectId: string;
  /* what the connection was told of the hierarchy since this was last asked */
  told: () => Promise<Array<SolutionChanges & { revision: number }>>;
  /* every item as the backend has it, in the order they were made */
  everything: () => Promise<Sent[]>;
  /* gives an item another name, as somebody else does: over another connection, or in the item's own files */
  rename: (id: string, to: string) => Promise<void>;
  close: () => void;
}

const sentNames = (level: Children): string[] => level.items.map(item => item.name);

/* The expectations every backend of Solution meets, with the items named as the project was opened. */
export function solutionContract(open: () => Promise<Subject>): Expectation[] {
  /* the subject, and the id of every item by the name it had when the project was opened */
  const subject = async (): Promise<Subject & { id: (name: string) => string; all: Sent[] }> => {
    const made = await open();
    const all = await made.everything();
    return {
      ...made,
      all,
      id: name => {
        const item = all.find(one => one.name === name);
        if (!item) {
          throw new Error('No item is called ' + name);
        }
        return item.id;
      },
    };
  };

  return [
    [
      'Read answers the root and its children, and says of every level how many items it holds',
      async () => {
        const { call, projectId, all, close } = await subject();
        const read = await call(Solution.method.read, { projectId });
        const [root, ...children] = leading(read.items, 1);
        assert.equal(root.id, read.rootId);
        assert.ok(children.length > 5 && children.length < all.length / 4, 'more than the first level was sent');
        assert.deepEqual(
          root.children,
          children.map(item => item.id),
        );
        assert.ok(children.every(item => item.parentId === root.id && item.entered));
        assert.equal(root.childCount, children.length);
        assert.equal(root.path, '');
        const ingestion = present(
          children.find(item => item.name === 'Ingestion'),
          'the one asked of children',
        );
        assert.deepEqual(
          [ingestion.container, ingestion.children, ingestion.childCount, ingestion.path],
          [true, [], 3, 'ingestion'],
        );
        /* a level that holds nothing says so, and an item that holds none is no level */
        for (const item of children) {
          assert.equal(item.childCount, all.filter(one => one.parentId === item.id).length, item.name);
        }
        close();
      },
    ],

    [
      'a level that is held open is sent, and told of from then on; one that is let go is not, nor what is below it',
      async () => {
        const { call, projectId, told, id, rename, close } = await subject();
        const read = await call(Solution.method.read, { projectId });
        let revision = read.revision;
        /* what was told since: its items, with a revision that follows the one before it */
        const since = async (): Promise<Sent[][]> =>
          (await told()).map(one => {
            assert.equal(one.revision, ++revision, 'the revisions a connection counts have a gap');
            return one.upserted;
          });
        /* a change in a level that is not open arrives without its items */
        await rename(id('Customer sync'), 'Customer feed');
        assert.deepEqual((await since()).flat(), []);

        const ingestion = await call(Solution.method.expand, { projectId, itemId: id('Ingestion') });
        assert.deepEqual(
          [ingestion.itemId, sentNames(ingestion)],
          [id('Ingestion'), ['Sources', 'Pipelines', 'Smart meter data flow']],
        );
        const pipelines = await call(Solution.method.expand, { projectId, itemId: id('Pipelines') });
        assert.equal(pipelines.items.length, 4);
        assert.ok(
          pipelines.items.every(
            item => item.parentId === id('Pipelines') && item.path.startsWith('ingestion/pipelines/'),
          ),
        );
        assert.equal(sentNames(pipelines).at(-1), 'Customer feed');
        await rename(id('Customer sync'), 'Customer sync');
        assert.deepEqual(
          (await since()).map(items => items.map(item => item.name)),
          [['Customer sync']],
        );

        /* letting go of a level lets go of the levels below it */
        await call(Solution.method.collapse, { projectId, itemId: id('Ingestion') });
        await rename(id('Customer sync'), 'Customer feed');
        await rename(id('Pipelines'), 'Flows');
        assert.deepEqual((await since()).flat(), []);
        /* and the root stays open: what changes among its children is told */
        await rename(id('Ingestion'), 'Intake');
        assert.deepEqual(
          (await since()).map(items => items.map(item => [item.name, item.children, item.childCount])),
          [[['Intake', [], 3]]],
        );
        /* an item that does not hold items is no level */
        await assert.rejects(call(Solution.method.expand, { projectId, itemId: id('Architecture overview') }), {
          code: 'invalid',
        });
        close();
      },
    ],

    [
      'Reveal answers the levels down to what is named, by its id or by its place on disk, and holds none of them open',
      async () => {
        const { call, projectId, told, id, rename, close } = await subject();
        await call(Solution.method.read, { projectId });
        const revealed = await call(Solution.method.reveal, {
          projectId,
          itemIds: [id('Customer sync'), id('Telemetry stream'), id('Asset model')],
        });
        /* each level once, and a level after the ones above it */
        assert.deepEqual(
          revealed.levels.map(level => level.itemId),
          [id('Atlas Platform'), id('Ingestion'), id('Pipelines'), id('Ontology')],
        );
        assert.ok(
          sentNames(nth(revealed.levels, 2)).includes('Customer sync') &&
            sentNames(nth(revealed.levels, 3)).includes('Asset model'),
        );
        await rename(id('Customer sync'), 'Customer feed');
        assert.deepEqual(
          (await told()).flatMap(one => one.upserted),
          [],
        );

        const place = present(
          nth(revealed.levels, 2).items.find(item => item.name === 'Telemetry stream'),
          'the one asked of revealed',
        ).path;
        assert.match(place, /^ingestion\/pipelines\/telemetry-stream/);
        const byPlace = await call(Solution.method.reveal, { projectId, path: place });
        assert.equal(byPlace.itemId, id('Telemetry stream'));
        assert.deepEqual(
          byPlace.levels.map(level => level.itemId),
          [id('Atlas Platform'), id('Ingestion'), id('Pipelines')],
        );
        assert.equal((await call(Solution.method.reveal, { projectId, path: 'no/such/place' })).itemId, '');
        /* an id nobody has is answered with nothing */
        assert.deepEqual((await call(Solution.method.reveal, { projectId, itemIds: ['nobody'] })).levels, []);
        close();
      },
    ],

    [
      'Find answers the items of some kinds, or the links, in the order they were made, with the levels down to them',
      async () => {
        const { call, projectId, all, close } = await subject();
        const kind = present(
          all.find(item => item.name === 'Customer sync'),
          'the one asked of all',
        ).kind;
        const found = await call(Solution.method.find, { projectId, kinds: [kind] });
        assert.deepEqual(
          found.itemIds,
          all.filter(item => item.kind === kind).map(item => item.id),
        );
        assert.ok(found.itemIds.length >= 4);
        const sent = new Map<string, Sent>(
          found.levels.flatMap(level => level.items.map((item): [string, Sent] => [item.id, item])),
        );
        assert.ok(found.itemIds.every(itemId => sent.has(itemId)));
        /* a level comes after the level its item is in */
        const seen = new Set([nth(found.levels, 0).itemId]);
        for (const level of found.levels) {
          assert.ok(seen.has(level.itemId), 'a level was sent before the level its item is in');
          for (const item of level.items) {
            seen.add(item.id);
          }
        }

        const links = await call(Solution.method.find, { projectId, links: true });
        assert.deepEqual(
          links.itemIds,
          all.filter(item => item.link).map(item => item.id),
        );
        /* four components and six applications */
        assert.equal(links.itemIds.length, 10);
        /* and with nothing asked, every item */
        assert.equal((await call(Solution.method.find, { projectId })).itemIds.length, all.length);
        close();
      },
    ],
  ];
}
