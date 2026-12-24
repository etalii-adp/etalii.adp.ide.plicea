/* What lightning-fs keeps its files in, with writes that can be gathered (etalii.adp spec 109): a worker that starts on
   the examples writes over a thousand files into the browser's database, and a transaction for each of them takes
   seconds where one for all of them takes a moment. While something is gathered, what is written is held in memory,
   read from there, and written in one transaction when it is over. Outside that, every write is its own transaction,
   refused or kept before it is answered, as lightning-fs's own backend does it; the database and its store are the
   ones that backend makes, so what a browser kept before is read as it was. */

/** What lightning-fs asks of where its files are kept: each by the number of its inode, and the tree under `!root`. */
export interface FsBackend {
  saveSuperblock: (superblock: unknown) => unknown;
  loadSuperblock: () => unknown;
  readFile: (inode: IDBValidKey) => unknown;
  writeFile: (inode: IDBValidKey, data: unknown) => unknown;
  unlink: (inode: IDBValidKey) => unknown;
  wipe: () => unknown;
  close: () => unknown;
}
/** A backend that can write and delete many at once: a value for each key, or GONE. */
export interface ManyAtOnce extends FsBackend {
  writeAll: (changes: ReadonlyMap<IDBValidKey, unknown>) => Promise<void>;
}
/** A backend whose writes can be gathered. */
export interface Gathering extends FsBackend {
  /** runs something, and writes what it wrote at once when it is over; refused as a whole where the storage refuses */
  gather: <T>(run: () => Promise<T>) => Promise<T>;
  /** over once nothing is gathered */
  settled: () => Promise<void>;
}

const ROOT = '!root';
/** What a key is changed to where it is deleted. */
export const GONE = Symbol('gone');

/* Has a backend's reads and writes taken together within one gathering, and keeps what was gathered last at hand. */
export function gathering(backend: ManyAtOnce): Gathering {
  let held: Map<IDBValidKey, unknown> | undefined;
  let depth = 0;
  let over: Promise<void> = Promise.resolve();
  /* what was gathered last stays at hand: it is read right after it was written, as a project that opens reads the
     examples, and reading it from memory spares a transaction for each file. A file that is written again or deleted
     is read from the backend from then on. */
  let recent = new Map<IDBValidKey, unknown>();
  return {
    saveSuperblock: superblock => (held ? void held.set(ROOT, superblock) : backend.saveSuperblock(superblock)),
    loadSuperblock: () => (held?.has(ROOT) ? held.get(ROOT) : backend.loadSuperblock()),
    readFile(inode) {
      if (held?.has(inode)) {
        const value = held.get(inode);
        return value === GONE ? undefined : value;
      }
      return recent.has(inode) ? recent.get(inode) : backend.readFile(inode);
    },
    writeFile(inode, data) {
      recent.delete(inode);
      return held ? void held.set(inode, data) : backend.writeFile(inode, data);
    },
    unlink(inode) {
      recent.delete(inode);
      return held ? void held.set(inode, GONE) : backend.unlink(inode);
    },
    wipe() {
      held?.clear();
      recent.clear();
      return backend.wipe();
    },
    close: () => backend.close(),
    async gather(run) {
      held ??= new Map();
      depth++;
      let done: () => void = () => undefined;
      if (depth === 1) {
        over = new Promise(resolve => {
          done = resolve;
        });
      }
      try {
        return await run();
      } finally {
        depth--;
        if (depth === 0) {
          const changes = held;
          held = undefined;
          try {
            if (changes.size) {
              await backend.writeAll(changes);
            }
            recent = new Map([...changes].filter(([key, value]) => key !== ROOT && value !== GONE));
          } finally {
            done();
          }
        }
      }
    },
    settled: () => over,
  };
}

/** The browser's database as lightning-fs keeps its files in it: the database `name`, in it the store `store`. */
export function idbBackend(name: string, store: string): ManyAtOnce {
  let opened: Promise<IDBDatabase> | undefined;
  const database = (): Promise<IDBDatabase> =>
    (opened ??= new Promise((resolve, reject) => {
      const asked = indexedDB.open(name);
      asked.onerror = () => {
        reject(asked.error ?? new Error('The database cannot be opened.'));
      };
      asked.onsuccess = () => {
        resolve(asked.result);
      };
      /* the first time: its one store */
      asked.onupgradeneeded = () => {
        asked.result.createObjectStore(store);
      };
    }));
  const within = async <T>(
    mode: IDBTransactionMode,
    run: (files: IDBObjectStore) => IDBRequest<T> | undefined,
  ): Promise<T | undefined> => {
    const db = await database();
    return new Promise((resolve, reject) => {
      const transaction = db.transaction(store, mode);
      let asked: IDBRequest<T> | undefined;
      transaction.oncomplete = () => {
        resolve(asked?.result);
      };
      transaction.onabort = transaction.onerror = () => {
        reject(transaction.error ?? new Error('The database refused it.'));
      };
      asked = run(transaction.objectStore(store));
    });
  };
  const put = (key: IDBValidKey, value: unknown): Promise<undefined> =>
    within('readwrite', files => void files.put(value, key)) as Promise<undefined>;
  return {
    saveSuperblock: superblock => put(ROOT, superblock),
    loadSuperblock: () => within('readonly', files => files.get(ROOT)),
    readFile: inode => within('readonly', files => files.get(inode)),
    writeFile: (inode, data) => put(inode, data),
    unlink: inode => within('readwrite', files => void files.delete(inode)),
    wipe: () => within('readwrite', files => void files.clear()),
    async close() {
      const db = await opened;
      opened = undefined;
      db?.close();
    },
    writeAll: async changes => {
      await within('readwrite', files => {
        for (const [key, value] of changes) {
          if (value === GONE) {
            files.delete(key);
          } else {
            files.put(value, key);
          }
        }
        return undefined;
      });
    },
  };
}
