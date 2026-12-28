/* What the agent is told of a canvas of Scribbles. */
import { NO_FILL, type ScribblesObject } from '../../document';
import { primitiveOf } from '../../../../../libraries/library-shapes/0.0.1/public';
import { type Doc, round } from './parts';

const what = (object: ScribblesObject): string =>
  object.type === 'shape'
    ? `${primitiveOf(object.primitive)?.name ?? object.primitive} shape`
    : object.type === 'text'
      ? (object.form ?? 'label')
      : object.type === 'line'
        ? 'line'
        : 'stroke';
const said = (text: string | undefined): string => (text ? `, says ${JSON.stringify(text)}` : '');

/* the drawing in words, the lowest first */
export function describe(doc: Doc): string {
  const objects = [...doc.drawing.objects].sort((a, b) => a.order - b.order || a.id.localeCompare(b.id));
  const lines = [`Objects (${objects.length}), from the lowest to the highest; a box is its top left corner and size:`];
  for (const object of objects) {
    const look = [
      'colour' in object && object.colour ? `colour ${object.colour}` : '',
      'fill' in object && object.fill && object.fill !== NO_FILL ? `fill ${object.fill}` : '',
    ]
      .filter(Boolean)
      .join(', ');
    const head = `- ${what(object)} ${object.id}`;
    if (object.type === 'line') {
      const end = (one: typeof object.from): string =>
        one.object ? `${one.object} (${one.anchor})` : `x ${round(one.x)}, y ${round(one.y)}`;
      const arrows = [
        object.begin && object.begin !== 'none' ? `begins with ${object.begin}` : '',
        object.end && object.end !== 'none' ? `ends with ${object.end}` : '',
      ]
        .filter(Boolean)
        .join(', ');
      lines.push(
        `${head}: from ${end(object.from)} to ${end(object.to)}${arrows ? ', ' + arrows : ''}${look ? ', ' + look : ''}${said(object.text)}`,
      );
      continue;
    }
    const box =
      object.width !== undefined && object.height !== undefined
        ? `at x ${round(object.x)}, y ${round(object.y)}, ${round(object.width)} × ${round(object.height)}`
        : `at x ${round(object.x)}, y ${round(object.y)}`;
    const text = object.type === 'stroke' ? '' : said(object.text);
    const turned = object.rotation ? `, turned ${round(object.rotation)}°` : '';
    lines.push(`${head} ${box}${turned}${look ? ', ' + look : ''}${text}`);
  }
  return lines.join('\n');
}
