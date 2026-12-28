/* What each letter code of the table is called in Esri's table, All_ID_Mapping_Latest.csv beside it (Esri, Apache-2.0,
   PROVENANCE.md), by the same key as table.ts and from the same row: where it is in the standard and what it is, the
   parts of the name separated by " : ". tests/legacy.test.ts holds the two together. */
import { ACTIVITIES } from './names/activities';
import { AIR } from './names/air';
import { FIRE_MEASURES } from './names/fire-measures';
import { LAND_SUPPORT } from './names/land-support';
import { LAND_THINGS } from './names/land-things';
import { LAND_UNITS } from './names/land-units';
import { MEASURES } from './names/measures';
import { SEA } from './names/sea';
import { SIGNALS } from './names/signals';
import { WEATHER } from './names/weather';

export const C_NAMES: Readonly<Record<string, string>> = {
  ...AIR,
  ...LAND_UNITS,
  ...LAND_SUPPORT,
  ...LAND_THINGS,
  ...MEASURES,
  ...FIRE_MEASURES,
  ...SEA,
  ...ACTIVITIES,
  ...WEATHER,
  ...SIGNALS,
};
