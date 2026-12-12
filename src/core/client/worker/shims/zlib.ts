/// <reference path="./pako.d.ts" />
/* `node:zlib` in the worker of the online version: inflateSync of a loose object of git (src/core/service/workspace/where.ts), with pako */
import { Buffer } from 'buffer';
import pako from 'pako';
export const inflateSync = (bytes: Uint8Array): Buffer => Buffer.from(pako.inflate(bytes));
export default { inflateSync };
