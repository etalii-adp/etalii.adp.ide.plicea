/* What other tools may use of collaborate (etalii.adp spec 110, its public face; spec 113, C4): what a tool says how its
   document is shared with. A tool that can be shared names collaborate in its needs and imports nothing of it but this. */
export type { FormOf, SharedForm, Welcomed } from '../../../../ide/ide-collaboration/0.0.1/public';
export type { Change, Lines, Shared, SharedObject } from '../../../../ide/ide-collaboration/0.0.1/public';
export type {
  CanvasDocument,
  CanvasNote,
  CanvasObject,
  CanvasShared,
} from '../../../../ide/ide-collaboration/0.0.1/public';
export { mergedText } from '../../../../ide/ide-hierarchy/0.0.1/service/public';
export { canvasForm, flowId, noteId, placeId } from './canvas';
export { sharedFormOf, sharedKinds } from './forms';
export { jsonForm, type JsonKind } from './json-form';
export { ordersOf } from './order';
export { textForm, type TextBlock, type TextShared } from './text';
