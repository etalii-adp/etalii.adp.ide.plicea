/* The catalogue of the administration portal (spec 101): the kinds a data folder is made of, each what its tool says
   of itself in the tools-kind.ts of its folder under src/core/tools/admin. It is a catalogue of its own: the one of the
   user portal holds none of these kinds, and this one none of that one's. */
import { VERSION as RELEASE } from '../../../version';
import { create } from '@bufbuild/protobuf';
import { adminTools } from '../../../../tools/set';
import { CatalogueSnapshotSchema, type CatalogueSnapshot } from '../../../../storage/gen/adp/storage/v1/catalogue_pb';
import { kindOf } from './kinds';

/* changes when a kind of the administration portal does */
const VERSION = '2026.3-admin-1';

export const adminCatalogue = (): CatalogueSnapshot =>
  create(CatalogueSnapshotSchema, {
    version: VERSION,
    product: RELEASE,
    kinds: (adminTools()?.kinds ?? []).map(kindOf),
    words: {},
    /* a level of a data folder takes what its kind says, and nothing where the kind says nothing */
    defaultAccepts: [],
    options: [],
  });
