/* The tokens a visitor of the online version pushes their own repository with (etalii.adp spec 106, FR-020, FR-025,
   FR-026): the one given for a push is used for that push only; one the visitor asked this browser to remember is kept
   in the browser's database under the repository's address, and nowhere else. A token the hosting service refused is
   forgotten at once. "Forget Credentials" and Start Over forget every one. Nothing here is sent anywhere but to the
   service, through the relay, by the push itself. */

/** Where remembered tokens are kept: the browser's database in the worker, memory in the tests. */
export interface TokenStore {
  get: (address: string) => Promise<string | undefined>;
  set: (address: string, token: string) => Promise<void>;
  delete: (address: string) => Promise<void>;
  clear: () => Promise<void>;
}

/* A store of tokens that keeps them in memory only. */
export function memoryTokens(): TokenStore & { readonly kept: Map<string, string> } {
  const kept = new Map<string, string>();
  return {
    kept,
    get: address => Promise.resolve(kept.get(address)),
    set: (address, token) => {
      kept.set(address, token);
      return Promise.resolve();
    },
    delete: address => {
      kept.delete(address);
      return Promise.resolve();
    },
    clear: () => {
      kept.clear();
      return Promise.resolve();
    },
  };
}

/* the browser's database: one store, keyed by the repository's address */
export function browserTokens(name = 'plicea-credentials'): TokenStore {
  const STORE = 'tokens';
  const opened = (): Promise<IDBDatabase> =>
    new Promise((done, failed) => {
      const asked = indexedDB.open(name, 1);
      asked.onupgradeneeded = () => asked.result.createObjectStore(STORE);
      asked.onsuccess = () => {
        done(asked.result);
      };
      asked.onerror = () => {
        failed(asked.error ?? new Error('The store of the credentials refused it.'));
      };
    });
  const at = async <T>(mode: IDBTransactionMode, does: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> => {
    const db = await opened();
    try {
      return await new Promise<T>((done, failed) => {
        const request = does(db.transaction(STORE, mode).objectStore(STORE));
        request.onsuccess = () => {
          done(request.result);
        };
        request.onerror = () => {
          failed(request.error ?? new Error('The store of the credentials refused it.'));
        };
      });
    } finally {
      db.close();
    }
  };
  return {
    get: address => at('readonly', store => store.get(address) as IDBRequest<string | undefined>),
    set: async (address, token) => void (await at('readwrite', store => store.put(token, address))),
    delete: async address => {
      await at('readwrite', store => store.delete(address));
    },
    clear: async () => {
      await at('readwrite', store => store.clear());
    },
  };
}

/* The tokens the browser's git pushes with: asked for where none is kept, and remembered where the person says so. */
export class Credentials {
  /* the token given for the push that is going on, with the address it is for */
  private lent: { token: string } | null = null;

  private readonly store: TokenStore;

  constructor(store: TokenStore) {
    this.store = store;
  }

  /** the token of the next push, remembered where that was asked */
  async lend(address: string, token: string, remember: boolean): Promise<void> {
    this.lent = token ? { token } : null;
    if (token && remember) {
      await this.store.set(address, token);
    }
  }
  /** the token to push to an address with: the one given for this push, or the one remembered for it */
  async forPush(address: string): Promise<string | undefined> {
    return this.lent?.token ?? (await this.store.get(address));
  }
  /** the push is over: a token given for it alone is gone */
  done(): void {
    this.lent = null;
  }
  /** the service refused the token: it is not kept, nor used again */
  async refused(address: string): Promise<void> {
    this.lent = null;
    await this.store.delete(address);
  }
  async forgetAll(): Promise<void> {
    this.lent = null;
    await this.store.clear();
  }
}
