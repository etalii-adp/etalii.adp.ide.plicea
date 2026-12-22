/* How an image is shared by a collaboration (spec 102): what is done to the picture, and everything that is drawn on it,
   each an object of its own (objects.ts), and its file, which is JSON, as what a guest's page reads. The picture file
   itself is not sent: a guest sees what is drawn. Nothing here reads a disk, draws, or knows a network. */
import type { Sharing } from '../../../../../ide/ide-collaboration/0.0.1/public';
import { untouched, type ImageDocument } from '../../document';
import { IMAGE_LINES, imageDocOf, imageNeedsIds, imageSharedOf, isImageDocument, type ImageObject } from './objects';

export const form: Sharing = kit =>
  kit.jsonForm<ImageDocument, ImageObject>({
    kind: 'image-document',
    fileKind: 'adp/document-image@0.0.1',
    called: 'image',
    lines: IMAGE_LINES,
    isDocument: isImageDocument,
    empty: () => untouched(),
    sharedOf: (doc, before) => imageSharedOf(kit.ordersOf, doc, before),
    docOf: imageDocOf,
    rewrite: imageNeedsIds,
    wrong: 'An image names a picture file, says how it is turned and adjusted, and holds what is drawn on it.',
  });
