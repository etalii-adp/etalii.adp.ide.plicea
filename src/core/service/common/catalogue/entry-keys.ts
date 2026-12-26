/* The keys a kind lets the entry of one of its files carry (etalii.adp spec 117, FR-016), as the service has them: of
   the settings schemas of the sets of tools that hold for the call (src/core/loader/set.ts, allTools), which the form on
   disk reads entries by (src/core/loader/entry-keys.ts). Importing this hands them over; the sets are read when a key is
   asked for, never while a module loads. */
import { allTools, type ToolSet } from '../../../loader/set';
import { entryKeysFrom, kindsKnownFrom } from '../../../loader/entry-keys';

entryKeysFrom(() => {
  try {
    return allTools().flatMap(set => (set.settingsSchemas ? [set.settingsSchemas] : []));
  } catch {
    /* an entry point that was given only what the pages read of its tools reads no .adp by itself */
    return [];
  }
});
/* the kinds each set knows, made once a set: an element is asked of for every entry a level is read with, ten thousand
   times for a folder of ten thousand files */
const calledIn = new WeakMap<object, ReadonlySet<string>>();
const calledOf = (set: ToolSet): ReadonlySet<string> => {
  let called = calledIn.get(set.kinds);
  if (!called) {
    calledIn.set(set.kinds, (called = new Set(set.kinds.flatMap(kind => [kind.called, ...(kind.formerly ?? [])]))));
  }
  return called;
};
kindsKnownFrom(() => {
  try {
    const sets = allTools().map(calledOf);
    return { has: (called: string) => sets.some(set => set.has(called)) };
  } catch {
    return new Set();
  }
});

export { choicesOf, entryKeysOf, entryValueFault } from '../../../loader/entry-keys';
