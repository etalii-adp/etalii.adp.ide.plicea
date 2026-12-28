/* Writes that are gathered (etalii.adp spec 109): what a run writes is held, read back as written, and kept at once
   when the run is over; outside a run every write is kept by itself. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { GONE, gathering, type ManyAtOnce } from '../../src/core/client/worker/gathered';

function kept() {
  const files = new Map<IDBValidKey, unknown>();
  const counted = { single: 0, many: 0, read: 0 };
  const backend: ManyAtOnce = {
    saveSuperblock: superblock => {
      counted.single++;
      files.set('!root', superblock);
    },
    loadSuperblock: () => files.get('!root'),
    readFile: inode => {
      counted.read++;
      return files.get(inode);
    },
    writeFile: (inode, data) => {
      counted.single++;
      files.set(inode, data);
    },
    unlink: inode => {
      counted.single++;
      files.delete(inode);
    },
    wipe: () => {
      files.clear();
    },
    close: () => undefined,
    writeAll(changes) {
      counted.many++;
      for (const [key, value] of changes) {
        if (value === GONE) {
          files.delete(key);
        } else {
          files.set(key, value);
        }
      }
      return Promise.resolve();
    },
  };
  return { files, counted, backend };
}

test('outside a run every write is kept by itself', () => {
  const { files, counted, backend } = kept();
  const fs = gathering(backend);
  void fs.writeFile(1, 'one');
  void fs.saveSuperblock('tree');
  assert.equal(files.get(1), 'one');
  assert.equal(fs.loadSuperblock(), 'tree');
  void fs.unlink(1);
  assert.equal(files.has(1), false);
  assert.deepEqual([counted.single, counted.many], [3, 0]);
});

test('what a run writes is read back in it and kept at once when it is over', async () => {
  const { files, counted, backend } = kept();
  const fs = gathering(backend);
  void fs.writeFile(500, 'before');
  const answer = await fs.gather(() => {
    for (let inode = 1; inode <= 100; inode++) {
      void fs.writeFile(inode, `file ${inode}`);
    }
    void fs.saveSuperblock('tree');
    void fs.unlink(500);
    void fs.unlink(100);
    assert.equal(files.size, 1, 'nothing is kept during the run');
    assert.equal(fs.readFile(7), 'file 7');
    assert.equal(fs.readFile(500), undefined);
    assert.equal(fs.loadSuperblock(), 'tree');
    return Promise.resolve('done');
  });
  assert.equal(answer, 'done');
  assert.equal(counted.many, 1);
  assert.equal(counted.single, 1);
  assert.equal(files.size, 100, '99 files and the tree');
  assert.equal(files.has(500), false);
  assert.equal(files.get('!root'), 'tree');
  await fs.settled();
});

test('what was gathered last is read from memory until it is written again or deleted', async () => {
  const { counted, backend } = kept();
  const fs = gathering(backend);
  await fs.gather(() => {
    void fs.writeFile(1, 'one');
    void fs.writeFile(2, 'two');
    return Promise.resolve();
  });
  assert.equal(fs.readFile(1), 'one');
  assert.equal(counted.read, 0);
  void fs.writeFile(1, 'again');
  assert.equal(fs.readFile(1), 'again');
  void fs.unlink(2);
  assert.equal(fs.readFile(2), undefined);
  assert.equal(counted.read, 2);
});

test('a run within a run is kept with the outer one, and a run that fails keeps what it wrote', async () => {
  const { files, counted, backend } = kept();
  const fs = gathering(backend);
  await fs.gather(async () => {
    await fs.gather(() => {
      fs.writeFile(1, 'inner');
      return Promise.resolve();
    });
    assert.equal(files.size, 0);
    void fs.writeFile(2, 'outer');
  });
  assert.deepEqual([counted.many, files.size], [1, 2]);
  await assert.rejects(
    fs.gather(() => {
      void fs.writeFile(3, 'half');
      return Promise.reject(new Error('stopped'));
    }),
    /stopped/,
  );
  assert.equal(files.get(3), 'half');
});
