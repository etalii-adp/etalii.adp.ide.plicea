/* Bytes as a text in base64, and back: how the document of a kind whose file is no text (ToolKind.binary, a picture) is
   handed from the service to its tool and back. Written for every side, since a page has no Buffer. */

/* how many bytes are made letters at once: a call takes no more arguments than some ten thousands */
const AT_ONCE = 0x6000;

/** Bytes as a text in base64. */
export function base64Of(bytes: Uint8Array): string {
  const parts: string[] = [];
  for (let at = 0; at < bytes.length; at += AT_ONCE) {
    /* a whole number of three bytes, so that no part but the last ends in = */
    parts.push(btoa(String.fromCharCode(...bytes.subarray(at, at + AT_ONCE))));
  }
  return parts.join('');
}

/** Whether a text is base64 as base64Of writes it. */
export const isBase64 = (text: string): boolean => text.length % 4 === 0 && /^[A-Za-z0-9+/]*={0,2}$/.test(text);

/** The bytes a text in base64 holds. */
export function bytesOf(text: string): Uint8Array<ArrayBuffer> {
  const read = atob(text);
  const bytes = new Uint8Array(read.length);
  for (let at = 0; at < read.length; at++) {
    bytes[at] = read.charCodeAt(at);
  }
  return bytes;
}
