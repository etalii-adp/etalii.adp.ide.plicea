/* Whether two texts are the same, in a time that does not tell where they first differ: Node has crypto.timingSafeEqual
   for this, which a page in the browser lacks. Aikido asks for it wherever a hash is compared
   (ts_node_timing_attack; Peter, 2026-12-23). Only whether they are as long as each other can be told from the time. */
export function sameText(a: string, b: string): boolean {
  if (a.length !== b.length) {
    return false;
  }
  let differs = 0;
  for (let at = 0; at < a.length; at++) {
    differs |= a.charCodeAt(at) ^ b.charCodeAt(at);
  }
  return differs === 0;
}
