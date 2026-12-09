/* What other tools may use of collaborate (etalii.adp spec 110, its public face; spec 113, C4): what a tool says how its
   document is shared with. A tool that can be shared names collaborate in its needs and imports nothing of it but this. */
export type { FormOf, SharedForm, Welcomed } from '../../../../core/storage/collaborate/forms';
export type { Change, Lines, Shared, SharedObject } from '../../../../core/storage/collaborate/patch';
export type {
  CanvasDocument,
  CanvasNote,
  CanvasObject,
  CanvasShared,
} from '../../../../core/storage/collaborate/canvas';
export { mergedText } from '../../../../core/storage/merge-text';
export { canvasForm, flowId, noteId, placeId } from './canvas';
export { sharedFormOf, sharedKinds } from './forms';
export { jsonForm, type JsonKind } from './json-form';
export { ordersOf } from './order';
export { textForm, type TextBlock, type TextShared } from './text';
