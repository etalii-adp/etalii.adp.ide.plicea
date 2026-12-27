/* The order of the objects of a list that a collaboration shares (spec 102): each object holds a number, and the list
   is its objects by their numbers. When a person changes the list, as much of it as can keep its numbers keeps them
   (the longest run that is still in order), and the objects between take numbers between those of their neighbours,
   so that a row moved, added or taken away changes the number of that row and no other. Only where two neighbours
   leave no room between them is every number given again. Nothing here knows a kind, draws, or knows a network. */
import { nth, present } from '../../../../../core/platform/present';

/* the smallest room between two numbers that a number is still put between */
const ROOM = 1e-9;

/* the places of the longest run of numbers that rise, of the numbers that are given */
function rising(numbers: ReadonlyArray<number | undefined>): Set<number> {
  /* ends[k] is the place of the smallest number that ends a rising run of k + 1 numbers; before[i] the place before i */
  const ends: number[] = [];
  const before = new Array<number>(numbers.length).fill(-1);
  numbers.forEach((value, at) => {
    if (value === undefined) {
      return;
    }
    let low = 0;
    let high = ends.length;
    while (low < high) {
      const middle = (low + high) >> 1;
      if (present(numbers[nth(ends, middle)], 'numbers[ends[middle]]') < value) {
        low = middle + 1;
      } else {
        high = middle;
      }
    }
    if (low > 0) {
      before[at] = nth(ends, low - 1);
    }
    ends[low] = at;
  });
  const kept = new Set<number>();
  for (let at = ends.at(-1) ?? -1; at >= 0; at = nth(before, at)) {
    kept.add(at);
  }
  return kept;
}

/* The numbers of a list of ids, in its order, keeping each number that was (was) where the order allows. */
export function ordersOf(ids: readonly string[], was: ReadonlyMap<string, number>): number[] {
  const known = ids.map(id => was.get(id));
  const kept = rising(known);
  const orders = new Array<number>(ids.length);
  if (!kept.size) {
    return ids.map((_, at) => at + 1);
  }
  let at = 0;
  while (at < ids.length) {
    if (kept.has(at)) {
      orders[at] = present(known[at], 'known[at]');
      at++;
      continue;
    }
    /* a run of objects that take new numbers, between two that keep theirs */
    let end = at;
    while (end < ids.length && !kept.has(end)) {
      end++;
    }
    const count = end - at;
    const high = end < ids.length ? present(known[end], 'known[end]') : undefined;
    const low = at > 0 ? orders[at - 1] : undefined;
    const from = low ?? present(high, 'high') - (count + 1);
    const to = high ?? present(low, 'low') + count + 1;
    const step = (to - from) / (count + 1);
    if (!(step > ROOM * Math.max(1, Math.abs(from)))) {
      return ids.map((_, place) => place + 1);
    }
    for (let one = 0; one < count; one++) {
      orders[at + one] = from + step * (one + 1);
    }
    at = end;
  }
  return orders;
}
