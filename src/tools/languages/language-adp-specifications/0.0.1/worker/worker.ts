/* The work of the ADP languages beside the service (src/core/platform/service/tool-work.ts): it hands over the copies
   of the schemas of DISL, DID, DESL, DED and FBL (schemas/, etalii.adp spec 126 FR-040), which are large, so that they
   are loaded when the first file of one of those languages is shown and by nobody who opens none (SC-006). The text of
   a file is held to them by the data languages' worker. Nothing here reaches a file, the network or a page. */
import type { ToolWork } from '../../../../../core/platform/service/tool-work';
import ded from '../schemas/ded.schema.json';
import desl from '../schemas/desl.schema.json';
import did from '../schemas/did.schema.json';
import disl from '../schemas/disl.schema.json';
import fbl from '../schemas/fbl.schema.json';

export const SCHEMAS: readonly object[] = [disl, did, desl, ded, fbl];

export const work: ToolWork = {
  run: request => {
    if ((request as { do?: unknown } | null)?.do !== 'schemas') {
      throw new Error('The ADP languages were asked something they do not answer.');
    }
    return SCHEMAS;
  },
};
