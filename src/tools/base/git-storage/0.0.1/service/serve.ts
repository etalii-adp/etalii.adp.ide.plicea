/* How git storage answers the Git service of the storage contract, with what the program hands it (etalii.adp spec
   113, FR-010, FR-011, contracts/store-host.md): gathered by tools.mjs by its being here, into what the program and
   the worker alone take in. */
import type { StoreHost } from '../../../../../core/platform/service/store-host';
import { serveGit } from './index';

export const serve: (host: StoreHost) => void = serveGit;
