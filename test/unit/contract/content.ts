/* The contract of writing several documents as one command, as every backend has to answer it (spec 098, research R9):
   the program, which gives every file a version. Each
   document is named with what it was read as; all of them are written or none is, and one Undo takes all of them back. */
import assert from 'node:assert/strict';
import { Refused } from '../../../src/core/storage/backend';
import { Content, type Document } from '../../../src/core/storage/gen/adp/storage/v1/content_pb';
import { History } from '../../../src/core/storage/gen/adp/storage/v1/history_pb';
import type { Expectation, Subject } from './solution';
import { nth } from '../../../src/core/platform/present';

const refusal = async (run: Promise<unknown>): Promise<Refused> => {
  try {
    await run;
  } catch (error) {
    if (error instanceof Refused) {
      return error;
    }
    throw error;
  }
  throw new Error('It was not refused.');
};

/* The expectations every backend of Content meets, on two text documents of the examples. */
export function contentContract(open: () => Promise<Subject>): Expectation[] {
  /* the subject with two documents of it that are text: two queries of the Atlas example */
  const subject = async () => {
    const made = await open();
    const { call, projectId } = made;
    const [one, two] = (await made.everything()).filter(
      item => item.kind === 'data-query-sql' && item.path.endsWith('.sql'),
    );
    assert.ok(one && two, 'The example has no two queries.');
    const read = (itemId: string): Promise<Document> => call(Content.method.read, { projectId, itemId });
    /* a document as a write of several names it: what it was read as, and its text from then on */
    const write = (doc: Document, text: string) => ({
      itemId: doc.itemId,
      baseRevision: doc.revision,
      baseVersion: doc.version,
      text,
    });
    const texts = async (): Promise<string[]> => [(await read(one.id)).text, (await read(two.id)).text];
    const history = async () => {
      const { entries, undoLabel, redoLabel } = await call(History.method.read, { projectId });
      return { entries: entries.map(entry => entry.label + (entry.undone ? ' (undone)' : '')), undoLabel, redoLabel };
    };
    return { ...made, one, two, read, write, texts, history };
  };

  return [
    [
      'WriteSeveral writes several documents as one command, which one Undo takes back and one Redo carries out again',
      async () => {
        const { call, projectId, one, two, read, write, texts, history, close } = await subject();
        const before = await texts();
        assert.ok(before.every(Boolean) && before[0] !== before[1]);
        const after = [before[0] + '-- one\n', before[1] + '-- two\n'];
        const written = await call(Content.method.writeSeveral, {
          projectId,
          label: 'Relate two queries',
          documents: [write(await read(one.id), nth(after, 0)), write(await read(two.id), nth(after, 1))],
        });
        assert.deepEqual(await texts(), after);
        /* a backend that gives a version gives the one each document has now, in the order they were asked in */
        const now = [await read(one.id), await read(two.id)];
        assert.equal(written.versions.length, 2);
        assert.deepEqual(
          written.versions,
          now.map(doc => doc.version),
        );
        /* it is one command, in the words it was given */
        assert.deepEqual(await history(), {
          entries: ['Relate two queries'],
          undoLabel: 'Relate two queries',
          redoLabel: '',
        });
        /* which one Undo takes back in both documents, and one Redo carries out in both */
        await call(History.method.undo, { projectId });
        assert.deepEqual(await texts(), before);
        assert.deepEqual((await history()).entries, ['Relate two queries (undone)']);
        await call(History.method.redo, { projectId });
        assert.deepEqual(await texts(), after);
        /* a command without words of its own is called by the items it wrote */
        await call(Content.method.writeSeveral, {
          projectId,
          documents: [write(await read(one.id), nth(before, 0)), write(await read(two.id), nth(before, 1))],
        });
        assert.equal((await history()).undoLabel, `Edit ${one.name}, ${two.name}`);
        close();
      },
    ],

    [
      'WriteSeveral is refused whole where one of its documents is no longer what was read, and nothing is written',
      async () => {
        const { call, projectId, one, two, read, write, texts, history, close } = await subject();
        const before = await texts();
        const [first, second] = [await read(one.id), await read(two.id)];
        /* the second document is written by itself in between, so what was read of it is no longer what is there */
        const between = before[1] + '-- in between\n';
        await call(Content.method.write, { projectId, ...write(second, between) });
        const told = await history();
        for (const documents of [
          [write(first, before[0] + '-- one\n'), write(second, before[1] + '-- two\n')],
          [write(second, before[1] + '-- two\n'), write(first, before[0] + '-- one\n')],
        ]) {
          const error = await refusal(call(Content.method.writeSeveral, { projectId, label: 'Relate', documents }));
          assert.equal(error.code, 'conflict');
          assert.deepEqual(await texts(), [before[0], between]);
          assert.deepEqual(await history(), told);
        }
        /* a document that is named twice, and an item that is not there, are refused as well */
        const twice = await refusal(
          call(Content.method.writeSeveral, {
            projectId,
            documents: [write(first, before[0] + '-- a\n'), write(first, before[0] + '-- b\n')],
          }),
        );
        assert.equal(twice.code, 'invalid');
        await refusal(
          call(Content.method.writeSeveral, {
            projectId,
            documents: [write(first, before[0] + '-- a\n'), { itemId: 'nothing-here', text: 'x' }],
          }),
        );
        assert.deepEqual(await texts(), [before[0], between]);
        assert.deepEqual(await history(), told);
        /* and with what is there now, the whole is written */
        await call(Content.method.writeSeveral, {
          projectId,
          label: 'Relate',
          documents: [write(first, before[0] + '-- one\n'), write(await read(two.id), before[1] + '-- two\n')],
        });
        assert.deepEqual(await texts(), [before[0] + '-- one\n', before[1] + '-- two\n']);
        close();
      },
    ],
  ];
}
