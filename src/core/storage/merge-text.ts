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

/* a text with two changes made of it, the one before the other */
const bothMade = (was: string, before: Stretch, after: Stretch): string =>
  was.slice(0, before.from) + before.put + was.slice(before.to, after.from) + after.put + was.slice(after.to);

/* The same change where it ends at a place or before it, nothing where it cannot. What only takes away or only puts in
   can be said at more than one place: of two elements that begin alike, the first is gone whether it went from its own
   beginning or from where the two differ, up to the same place in the second. Such a stretch goes to the left as long
   as what it leaves is the same. */
function endingBy(was: string, stretch: Stretch, place: number): Stretch | undefined {
  let { from, to, put } = stretch;
  if (from !== to && put) {
    return undefined;
  }
  while (to > place) {
    const before = was.charAt(from - 1);
    if (before !== (put ? put.at(-1) : was[to - 1])) {
      return undefined;
    }
    from--;
    to--;
    put = put ? before + put.slice(0, -1) : '';
  }
  return { from, to, put };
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
  if (one.from < two.to && two.from < one.to) {
    /* they overlap as they are said, and may not where one of them is said further to the left */
    const [before, after] = [endingBy(was, one, two.from), endingBy(was, two, one.from)];
    if (before) {
      return bothMade(was, before, two);
    }
    if (after) {
      return bothMade(was, after, one);
    }
  }
  /* two inserts at one place: in the order they came */
  if (one.from === one.to && two.from === two.to && one.from === two.from) {
    return was.slice(0, one.from) + one.put + two.put + was.slice(one.to);
  }
  if (one.to <= two.from) {
    return bothMade(was, one, two);
  }
  if (two.to <= one.from) {
    return bothMade(was, two, one);
  }
  /* they overlap: what both take away is gone, and what each put is there, first's first */
  const from = Math.min(one.from, two.from);
  const to = Math.max(one.to, two.to);
  return was.slice(0, from) + one.put + two.put + was.slice(to);
}
