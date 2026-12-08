/* A wire to a simulated world in the test's own process, with what can go wrong on the way: the tests of the wire and
   of two pages on one world use it until they are moved onto the program's service (etalii.adp spec 109, T036). */
import type { World } from '../../src/service/backends/common/server/core';
import { Wire, type WireOptions } from '../../src/service/backends/common/wire/client';
import { serve } from '../../src/service/backends/common/wire/service';
import { isAnswer } from '../../src/service/backends/loopback';
import { noFaults, pair, type Faults } from '../../src/service/backends/loopback/pair';

export function loopback(world: World, options: Partial<WireOptions> = {}, faults: Faults = noFaults()): Wire {
  return new Wire(
    'loopback',
    () => {
      const [near, far] = pair(faults, isAnswer);
      serve(world, far);
      return near;
    },
    options,
  );
}
