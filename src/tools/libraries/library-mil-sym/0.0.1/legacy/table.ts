/* What a letter code of 15 characters (MIL-STD-2525B and C, APP-6B) is in MIL-STD-2525D and APP-6D, by the first ten
   characters of the code with its affiliation and its status as -: the symbol set and the entity, 8 digits, and its two
   modifiers, 2 digits each. Made from All_ID_Mapping_Latest.csv beside it (Esri, Apache-2.0, PROVENANCE.md), keeping
   the codes it gives a symbol of 2525D, and of a code it gives two, the one of 2525C; tests/legacy.test.ts holds the
   two together. */
import { ACTIVITIES } from './digits/activities';
import { AIR } from './digits/air';
import { FIRE_MEASURES } from './digits/fire-measures';
import { LAND_SUPPORT } from './digits/land-support';
import { LAND_THINGS } from './digits/land-things';
import { LAND_UNITS } from './digits/land-units';
import { MEASURES } from './digits/measures';
import { SEA } from './digits/sea';
import { SIGNALS } from './digits/signals';
import { WEATHER } from './digits/weather';

export const C_TO_D: Readonly<Record<string, string>> = {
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
