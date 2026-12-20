/* The keys a kind lets the entry of one of its files carry (etalii.adp spec 117, FR-016), as the service has them: of
   the settings schemas of the sets of tools that hold for the call (src/core/loader/set.ts, allTools), which the form on
   disk reads entries by (src/core/disk/entry-keys.ts). Importing this hands them over; the sets are read when a key is
   asked for, never while a module loads. */
import { allTools } from '../../../loader/set';
import { entryKeysFrom, kindsKnownFrom } from '../../../disk/entry-keys';

entryKeysFrom(() => {
  try {
    return allTools().flatMap(set => (set.settingsSchemas ? [set.settingsSchemas] : []));
  } catch {
    /* an entry point that was given only what the pages read of its tools reads no .adp by itself */
    return [];
  }
});
kindsKnownFrom(() => {
  try {
    return new Set(allTools().flatMap(set => set.kinds.flatMap(kind => [kind.called, ...(kind.formerly ?? [])])));
  } catch {
    return new Set();
  }
});

export { choicesOf, entryKeysOf, entryValueFault } from '../../../disk/entry-keys';
