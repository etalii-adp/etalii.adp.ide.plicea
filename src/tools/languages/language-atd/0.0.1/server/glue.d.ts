/* The glue of the language service's WebAssembly build as fetch.mjs writes it (glue.js, which is not committed): the
   server for a JavaScript host, started from the bytes of the build. */

/** Starts the build from its bytes, once: before it nothing of the glue may be called. */
export function start(bytes: Uint8Array): void;

/** The server: messages of the protocol in as JSON text, the messages to send out as a JSON array. */
export class WasmServer {
  /** A server that reads the files no client opened through the host: `read(path)` gives a file's text or null,
      `list(folder)` the paths of the `.atd` files of a folder. */
  static withFiles(read: (path: string) => string | null, list: (folder: string) => string[]): WasmServer;
  handle(message: string): string;
  /** whether a change waits for its diagnostics */
  pending(): boolean;
  /** the diagnostics of the changes since the last call, as a JSON array of messages */
  flush(): string;
  free(): void;
}
