/* The merge of two changes of one text (etalii.adp spec 107, research R6; spec 113, R8): what a text is once two
   people changed it at once, each change the one stretch between what the two texts start and end with alike, as a
   person types in one place at a time; where the stretches do not overlap both are kept, and where they do, both are
   kept as well, the one held first first. No character either typed is lost. Collaboration merges two changes of one
   block of a text document with it, and the storage merges a file's text with it. Nothing here knows a kind, draws, or
   knows a network. */

/* The blocks a text is made of: each a run of lines up to and with the blank lines after it. Put together they are
   the text. */
export function blocksIn(text: string): string[] {
  const blocks: string[] = [];
  const blank = /\n[ \t]*\n(?:[ \t]*\n)*/g;
  let from = 0;
  for (let found = blank.exec(text); found; found = blank.exec(text)) {
    blocks.push(text.slice(from, found.index + found[0].length));
    from = found.index + found[0].length;
  }
  if (from < text.length || !blocks.length) {
    blocks.push(text.slice(from));
  }
  return blocks;
}

/* ---- the merge of two stretches ------------------------------------------------------------------------------- */

/* the one stretch that was replaced from one text to another: where it starts, where it ends in the first, and what
   is in its place */
interface Stretch {
  from: number;
  to: number;
  put: string;
}
function stretchOf(was: string, now: string): Stretch {
  let start = 0;
  const most = Math.min(was.length, now.length);
  while (start < most && was[start] === now[start]) {
    start++;
  }
  let end = 0;
  while (end < most - start && was[was.length - 1 - end] === now[now.length - 1 - end]) {
    end++;
  }
  return { from: start, to: was.length - end, put: now.slice(start, now.length - end) };
}

/* What a text is once two people changed it from was, the one to first and the other to second: both changes, each
   the one stretch it is. Where they do not overlap each is made where it was; where they do, the stretch both cover
   holds what first put there and then what second put, so that nothing either typed is lost. */
export function mergedText(was: string, first: string, second: string): string {
  if (first === was) {
    return second;
  }
  if (second === was || first === second) {
    return first;
  }
  const one = stretchOf(was, first);
  const two = stretchOf(was, second);
  /* two inserts at one place: in the order they came */
  if (one.from === one.to && two.from === two.to && one.from === two.from) {
    return was.slice(0, one.from) + one.put + two.put + was.slice(one.to);
  }
  if (one.to <= two.from) {
    return was.slice(0, one.from) + one.put + was.slice(one.to, two.from) + two.put + was.slice(two.to);
  }
  if (two.to <= one.from) {
    return was.slice(0, two.from) + two.put + was.slice(two.to, one.from) + one.put + was.slice(one.to);
  }
  /* they overlap: what both take away is gone, and what each put is there, first's first */
  const from = Math.min(one.from, two.from);
  const to = Math.max(one.to, two.to);
  return was.slice(0, from) + one.put + two.put + was.slice(to);
}
