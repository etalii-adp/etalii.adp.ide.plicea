/* The JRXML of texts, shapes and pictures, in both forms. */
import { type Box, cdataOf, tag } from '../../../../libraries/library-report/0.0.1/public';
import { newUuid } from '../disk/values';
import type { Form } from './reading/dialect-items';
import { isExpression, javaIn, written } from './expression';
import { nonEmpty } from '../../../../../core/platform/present';

export const COMPONENTS = 'http://jasperreports.sourceforge.net/jasperreports/components'; // NOSONAR -- the name of a namespace, which is never opened
/** An element that holds an expression of Java. */
export const java = (name: string, text: string): string => tag(name, {}, cdataOf(text));
export const whole = (value: number, least = 0): number => Math.max(least, Math.round(value));
export type Attributes = Readonly<Record<string, string | number | undefined>>;
/** Where an item lies, as its attributes say it, with an id of its own. */
export const placed = (box: Box, more: Attributes = {}): Attributes => ({
  x: whole(box.x),
  y: whole(box.y),
  width: whole(box.width, 1),
  height: whole(box.height, 1),
  uuid: newUuid(),
  ...more,
});
/* what is new goes on below what grows above it */
export const floats = { positionType: 'Float' } as const;

export interface TextLook {
  readonly size?: number;
  readonly bold?: boolean;
  readonly align?: string;
  readonly valign?: string;
  readonly colour?: string;
  readonly pattern?: string;
}
const SIDES: Readonly<Record<string, string>> = {
  left: 'Left',
  center: 'Center',
  right: 'Right',
  top: 'Top',
  middle: 'Middle',
  bottom: 'Bottom',
};
/** A look as the report writes it. */
export const sideOf = (said: string): string => SIDES[said.toLowerCase()] ?? said;
/** A text: words as they are, or a field that says what an expression comes to. */
export function textMarkup(form: Form, words: string, place: Attributes, look: TextLook = {}): string {
  const worked = isExpression(words);
  const [align, valign] = [look.align && sideOf(look.align), look.valign && sideOf(look.valign)];
  const pattern = worked ? nonEmpty(look.pattern) : undefined;
  const field: Attributes = worked ? { textAdjust: 'StretchHeight', pattern } : {};
  const said = worked ? cdataOf(javaIn(words)) : cdataOf(words);
  if (form === 7) {
    return tag(
      'element',
      {
        kind: worked ? 'textField' : 'staticText',
        ...place,
        fontSize: look.size,
        ...field,
        ...(worked ? { blankWhenNull: 'true' } : {}),
        bold: look.bold ? 'true' : undefined,
        hTextAlign: align,
        vTextAlign: valign,
        forecolor: look.colour,
      },
      tag(worked ? 'expression' : 'text', {}, said),
    );
  }
  const font = { size: look.size, isBold: look.bold ? 'true' : undefined };
  return tag(
    worked ? 'textField' : 'staticText',
    { ...field, ...(worked ? { isBlankWhenNull: 'true' } : {}) },
    tag('reportElement', { ...place, forecolor: look.colour }),
    Boolean(align || valign || look.size || look.bold) &&
      tag(
        'textElement',
        { textAlignment: align, verticalAlignment: valign },
        Boolean(look.size || look.bold) && tag('font', font),
      ),
    tag(worked ? 'textFieldExpression' : 'text', {}, said),
  );
}
/** A rectangle, an ellipse or a line. */
export function shapeMarkup(form: Form, kind: 'rectangle' | 'ellipse' | 'line', place: Attributes): string {
  const pen = tag('pen', { lineWidth: '1.0', lineColor: '#8A919E' });
  const own = kind === 'line' ? place : { ...place, mode: 'Transparent' };
  return form === 7
    ? tag('element', { kind, ...own }, pen)
    : tag(kind, {}, tag('reportElement', own), tag('graphicElement', {}, pen));
}
/* a constant of Java holds so many bytes at the most: a longer text is put together while the report runs */
const MOST = 60_000;
/** A text of Java, or a long one put together of several. */
export function joined(parts: readonly string[]): string {
  return parts.length === 1 ? (parts[0] ?? '""') : `String.join("",\n${parts.map(one => `  ${one}`).join(',\n')}\n)`;
}
/** The expression of a picture: an address or an expression as it is said, or the bytes of one kept in the report. */
export function pictureJava(source: string): string {
  const data = /^data:image\/([\w.+-]+);base64,(.*)$/s.exec(source);
  if (!data) {
    return written(source);
  }
  const [, type = '', bytes = ''] = data;
  if (!/^(?:png|jpeg|gif|bmp|x-png|webp|svg\+xml)$/.test(type)) {
    throw new Error('A JasperReports report keeps pictures of the types PNG, JPEG, GIF, BMP and SVG.');
  }
  const parts: string[] = [];
  for (let at = 0; at < bytes.length; at += MOST) {
    parts.push(`"${bytes.slice(at, at + MOST)}"`);
  }
  return `new java.io.ByteArrayInputStream(java.util.Base64.getDecoder().decode(${joined(parts)}))`;
}
/** A picture, kept in the report itself. */
export function imageMarkup(form: Form, source: string, place: Attributes): string {
  const own = { scaleImage: 'RetainShape', onErrorType: 'Blank' };
  return form === 7
    ? tag('element', { kind: 'image', ...place, ...own }, java('expression', pictureJava(source)))
    : tag('image', own, tag('reportElement', place), java('imageExpression', pictureJava(source)));
}
