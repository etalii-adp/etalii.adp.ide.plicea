/* The core reaches the network through this module alone (ADP-BOUNDARY-008; scripts/checks-outside.mjs): a request over
   HTTP, and a WebSocket. A tool asks ide-io instead, and a page the storage. */

/** What an address answers over HTTP. */
export function requested(address: string, init?: RequestInit): Promise<Response> {
  return fetch(address, init);
}
/** A WebSocket to an address, which starts to connect at once. */
export function socketTo(address: string, protocols: readonly string[] = []): WebSocket {
  return new WebSocket(address, [...protocols]);
}
