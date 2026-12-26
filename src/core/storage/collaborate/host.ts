/* A collaboration at the host (spec 102, data-model.md, contracts/protocol.md): its links, its participants, the steps
   of each, and the drawing, which is changed here alone (FR-011). A guest's message is checked before anything is
   done with it (FR-047); a guest that may only look has every change refused here, whatever its page shows (FR-031).
   The page hands it the drawing as it is, a way to write it for the collaboration, and the breadcrumb; it hands the
   page what the others are doing. Nothing here draws or knows a network: it speaks through a Wire. */
import { PROTOCOL_VERSION } from './protocol';

export { PROTOCOL_VERSION };
