/* The file system the browser's git works on, and the bytes it reads and writes there. */

/* oxlint-disable typescript/method-signature-style -- methods, so that Node's fs, whose functions are overloaded, and the worker's are taken as one */
/** The part of a file system the browser's git and isomorphic-git use: `node:fs/promises` as the clone's worker has it. */
export interface RunnerFs {
  promises: {
    readFile(path: string, options?: 'utf8' | { encoding?: 'utf8' }): Promise<string | Uint8Array>;
    writeFile(path: string, data: string | Uint8Array, options?: unknown): Promise<void>;
    unlink(path: string): Promise<void>;
    readdir(path: string): Promise<string[]>;
    mkdir(path: string, options?: unknown): Promise<unknown>;
    rmdir(path: string): Promise<void>;
    stat(path: string): Promise<{
      isDirectory(): boolean;
      isFile(): boolean;
      isSymbolicLink(): boolean;
      size: number;
      mtimeMs: number;
      mode: number;
    }>;
    lstat(path: string): Promise<{
      isDirectory(): boolean;
      isFile(): boolean;
      isSymbolicLink(): boolean;
      size: number;
      mtimeMs: number;
      mode: number;
    }>;
    readlink?(path: string): Promise<string>;
    symlink?(target: string, path: string): Promise<void>;
    chmod?(path: string, mode: number): Promise<void>;
  };
}
/* oxlint-enable typescript/method-signature-style */

export const encoder = new TextEncoder();
export const decoder = new TextDecoder();
export type Bytes = Uint8Array;
/* Buffer is there in Node and, by the worker's own copy of it, in the browser: isomorphic-git needs it as well */
export const asBuffer = (bytes: Bytes): Buffer =>
  (globalThis as unknown as { Buffer: { from: (bytes: Bytes) => Buffer } }).Buffer.from(bytes);
