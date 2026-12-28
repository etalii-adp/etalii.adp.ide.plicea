/* `node:zlib` in the worker of the online version: inflateSync of a loose object of git (src/core/service/workspace/files/where.ts), with pako */
import { Buffer } from 'buffer';
import pako from 'pako';
export const inflateSync = (bytes: Uint8Array): Buffer => Buffer.from(pako.inflate(bytes));
// oxlint-disable-next-line import/no-default-export -- a module of Node is imported as one thing too
export default { inflateSync };
