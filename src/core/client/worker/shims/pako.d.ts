/* the one call of pako the worker makes (shims/zlib.ts); pako 1 ships no types */
declare module 'pako' {
  const pako: {
    inflate: (bytes: Uint8Array) => Uint8Array;
    inflateRaw: (bytes: Uint8Array) => Uint8Array;
    ungzip: (bytes: Uint8Array) => Uint8Array;
    deflateRaw: (bytes: Uint8Array) => Uint8Array;
    gzip: (bytes: Uint8Array) => Uint8Array;
  };
  export default pako;
}
