/* What a browser keeps for Plicea is reached through this module alone (ADP-BOUNDARY-008; scripts/checks-outside.mjs):
   its two storages of texts and its databases. */
import { perhaps } from './platform/present';

/* a storage of the browser by its name, or nothing where the browser keeps it from the page */
export const area = (name: 'sessionStorage' | 'localStorage'): Storage | null => {
  try {
    return perhaps(globalThis[name]) ?? null;
  } catch {
    return null;
  }
};

/** A database of the browser by its name, made with its one store the first time. `refused` is said where the browser
    gives no reason of its own. */
export function databaseOf(name: string, store: string, refused: string): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const asked = indexedDB.open(name);
    asked.onerror = () => {
      reject(asked.error ?? new Error(refused));
    };
    asked.onsuccess = () => {
      resolve(asked.result);
    };
    asked.onupgradeneeded = () => {
      asked.result.createObjectStore(store);
    };
  });
}
