/* What the program reads of Node's globals, in the worker of the online version (etalii.adp spec 105, research R2): put in
   front of the worker's bundle. `platform` is "browser", so the program watches folders as it does where a watcher
   tells the paths below a folder (src/core/service/workspace/watch.ts). */
import { Buffer } from 'buffer';

/* the package buffer knows no base64url, which the program writes a token in */
const written = Buffer.prototype as { toString: (encoding?: string, start?: number, end?: number) => string };
const toString = written.toString;
written.toString = function (this: Buffer, encoding?: string, start?: number, end?: number): string {
  if (encoding !== 'base64url') {
    return toString.call(this, encoding, start, end);
  }
  return toString
    .call(this, 'base64', start, end)
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/(?<!=)=+$/, '');
};
const from = Buffer.from;
(Buffer as unknown as { from: unknown }).from = function (value: unknown, encoding?: unknown, length?: unknown) {
  if (typeof value === 'string' && encoding === 'base64url') {
    return Buffer.from(value.replace(/-/g, '+').replace(/_/g, '/'), 'base64');
  }
  return (from as (...values: unknown[]) => Buffer).call(Buffer, value, encoding, length);
};

const globals = globalThis as unknown as { process?: unknown; Buffer?: unknown; global?: unknown };
globals.Buffer ??= Buffer;
globals.global ??= globalThis;
globals.process ??= {
  platform: 'browser',
  env: {},
  argv: [],
  versions: {},
  cwd: () => '/',
  nextTick: (step: (...values: unknown[]) => void, ...values: unknown[]) => {
    queueMicrotask(() => {
      step(...values);
    });
  },
  emitWarning: () => undefined,
  on: () => undefined,
  exit: () => undefined,
};
export {};
