/* What a tool describes its sharing with, on both sides (etalii.adp spec 116, FR-009, part C): the shape of a shared
   document, the patches between its versions, and the canvas a sharing tool keeps. A tool imports these here, of the
   IDE's collaboration, and never from the core, which keeps them in src/core/storage/collaborate/. */
export type {
  FormOf,
  DocumentPart,
  JsonKind,
  PartsKind,
  SharedForm,
  Sharing,
  SharingKit,
  Welcomed,
} from '../../../../core/platform/service/sharing';
export {
  applied,
  type Change,
  changeFrom,
  changeOf,
  isEmpty,
  KEPT_STEPS,
  mergedChange,
  patchOf,
  sentChange,
  Steps,
  type Taken,
} from '../../../../core/storage/collaborate/patch';
export { type Lines, type Shared, type SharedObject } from '../../../../core/platform/service/sharing';
/* the name a guest asks the bytes of a file by, of those a form says it shares (SharedForm.bytes) */
export { BYTES, TOOL } from '../../../../core/storage/collaborate/protocol';
export type {
  CanvasDocument,
  CanvasNote,
  CanvasObject,
  CanvasShared,
} from '../../../../core/storage/collaborate/canvas';
