/* What is wrong in an image beside what keeps its tool from reading it: the picture file it shows is not there or is no
   picture, it is cropped to what the picture has not, and something drawn on it cannot be shown. The service checks it
   whenever the document or the picture file changes. An image that names no picture file yet is no fault: its page asks
   for one. */
import type { Finding, FindingChecks } from '../../../../../../core/platform/service/statement';
import { imageInfo } from '../../../../../libraries/library-image/0.0.1/public';
import { isColour, MARK_LABELS, turnedSize } from '../../client/operations';
import type { ImageDocument } from '../../document';
import { isImageDocument } from '../collaborate/objects';

function ofMarks({ marks }: ImageDocument): Finding[] {
  const found: Finding[] = [];
  const seen = new Set<string>();
  for (const { id, kind, colour, points, text } of marks) {
    const what = MARK_LABELS[kind];
    if (seen.has(id)) {
      found.push({ message: `Two things drawn on the picture have the id ${id}`, severity: 'error' });
    }
    seen.add(id);
    if (!isColour(colour)) {
      found.push({ message: `${what} ${id}: "${colour}" is no colour, as #e5322d is`, severity: 'error' });
    }
    if (kind === 'pen' && (!points?.length || points.length % 2)) {
      found.push({ message: `${what} ${id}: its points are not pairs of numbers`, severity: 'error' });
    }
    if (kind === 'text' && !text) {
      found.push({ message: `${what} ${id} says nothing, and is not seen`, severity: 'warning' });
    }
  }
  return found;
}

export const checks: FindingChecks = async ({ document: doc, besideBytes }) => {
  if (!isImageDocument(doc)) {
    return [];
  }
  const found = ofMarks(doc);
  if (!doc.image || !besideBytes) {
    return found;
  }
  const bytes = await besideBytes(doc.image);
  if (!bytes) {
    found.push({
      message: `The picture file "${doc.image}" is not there: choose another in the image`,
      severity: 'error',
    });
    return found;
  }
  const info = imageInfo(bytes);
  if (!info) {
    found.push({
      message: `"${doc.image}" is not shown: it is no PNG, JPEG, BMP or GIF picture, whatever its name says`,
      severity: 'error',
    });
    return found;
  }
  const { width, height } = turnedSize(info, doc.turn);
  if (doc.crop) {
    const { x, y, width: wide, height: high } = doc.crop;
    if (x < 0 || y < 0 || wide <= 0 || high <= 0 || x + wide > width || y + high > height) {
      found.push({
        message: `It is cropped to a part the picture does not have: the picture is ${width} by ${height} pixels`,
        severity: 'warning',
      });
    }
  }
  return found;
};
