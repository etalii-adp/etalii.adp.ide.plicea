/* What the items of a report look like: what an item says itself, then what its style says and the styles that one
   follows, then the style of the whole report. A style may look otherwise where a condition holds, and an item may set a
   look by an expression. */
import {
  attributeOf,
  childOf,
  childrenOf,
  colourOf,
  isTrue,
  PLAIN,
  saidAt,
  textOfValue,
  under,
  type Dressed,
  type Look,
  type LookName,
} from '../../../../libraries/library-report/0.0.1/public';
import type { XmlElement } from '../../../../libraries/library-xml/0.0.1/public';
import { kindOf, lookBy, penPath, slotIn } from './reading/dialect-items';
import { comesTo, type Where } from './evaluate';
import { nonEmpty } from '../../../../../core/platform/present';

/* the attributes a style says a look with, in either form and in older files */
const IN_STYLE: Readonly<Partial<Record<LookName | 'mode', readonly string[]>>> = {
  font: ['fontName'],
  size: ['fontSize'],
  bold: ['isBold', 'bold'],
  italic: ['isItalic', 'italic'],
  underline: ['isUnderline', 'underline'],
  colour: ['forecolor'],
  fill: ['backcolor'],
  align: ['hTextAlign', 'hAlign'],
  valign: ['vTextAlign', 'vAlign'],
  format: ['pattern'],
  mode: ['mode'],
};
/* the name the slots of an item have for a look (dialect.ts) */
const IN_ITEM: Readonly<Partial<Record<LookName | 'mode', string>>> = {
  font: 'font',
  size: 'size',
  bold: 'bold',
  italic: 'italic',
  underline: 'underline',
  colour: 'forecolor',
  fill: 'backcolor',
  align: 'align',
  valign: 'valign',
  format: 'pattern',
  mode: 'mode',
};
/** The styles that hold for something with a style of a name, the strongest first; where a place of the report is given,
    those of the conditions that hold there as well. */
export function stylesOf(root: XmlElement, name: string | undefined, where?: Where): XmlElement[] {
  const all = childrenOf(root, 'style');
  const found: XmlElement[] = [];
  const seen = new Set<string>();
  const main = all.find(one => (attributeOf(one, 'isDefault') ?? attributeOf(one, 'default')) === 'true');
  let next = nonEmpty(name);
  while (next && !seen.has(next)) {
    seen.add(next);
    const own = next;
    const style = all.find(one => attributeOf(one, 'name') === own);
    if (style) {
      if (where) {
        const holds = childrenOf(style, 'conditionalStyle').filter(one =>
          isTrue(comesTo(saidAt(one, 'conditionExpression'), where)),
        );
        found.push(...holds.reverse().map(one => childOf(one, 'style') ?? one));
      }
      found.push(style);
    }
    next = style && attributeOf(style, 'style');
  }
  if (main && !found.includes(main)) {
    found.push(main);
  }
  return found;
}
const inStyles = (styles: readonly XmlElement[], look: LookName | 'mode'): string | undefined =>
  styles.flatMap(style => (IN_STYLE[look] ?? []).flatMap(one => attributeOf(style, one) ?? []))[0];
const isShape = (element: XmlElement): boolean => ['rectangle', 'ellipse', 'line'].includes(kindOf(element) ?? '');
const flag = (said: string | undefined): boolean | string | undefined =>
  said === 'true' || said === 'false' ? said === 'true' : said;

/** What an item looks like as it is written, by itself and by its style. */
export function lookOf(root: XmlElement, element: XmlElement): Look {
  const styles = stylesOf(root, slotIn(element, 'style'));
  const of = (look: LookName | 'mode'): string | undefined =>
    (look === 'mode' ? undefined : lookBy(element, look)) ??
    slotIn(element, IN_ITEM[look] ?? '') ??
    inStyles(styles, look);
  const pen = (name: string): string | undefined =>
    [under(element, penPath(element)), ...styles.map(one => under(one, isShape(element) ? 'pen' : 'box/pen'))].flatMap(
      one => (one && attributeOf(one, name)) ?? [],
    )[0];
  const mode = lookBy(element, 'fill') === undefined ? of('mode') : 'Opaque';
  const isFilled = mode ? mode === 'Opaque' : isShape(element);
  const look = {
    font: of('font'),
    size: of('size')?.replace(/\.0$/, ''),
    bold: flag(of('bold')),
    italic: flag(of('italic')),
    underline: flag(of('underline')),
    colour: of('colour'),
    fill: isFilled ? of('fill') : undefined,
    align: of('align'),
    valign: of('valign'),
    format: of('format'),
    lineColour: pen('lineColor'),
    lineWidth: pen('lineWidth')?.replace(/\.0$/, ''),
  };
  return Object.fromEntries(Object.entries(look).filter(([, value]) => value !== undefined));
}
const SIDES = ['left', 'right', 'top', 'bottom'] as const;
const colour = (said: string | undefined): string | undefined =>
  colourOf(/^0x|^\d+$/.test(said ?? '') ? `#${Number(said).toString(16).padStart(6, '0')}` : said);
/** What an item, or a cell of a table, looks like in a place of the report. */
export function dressed(root: XmlElement, element: XmlElement, where: Where): Dressed {
  const isItem = !!kindOf(element);
  const styles = stylesOf(root, isItem ? slotIn(element, 'style') : attributeOf(element, 'style'), where);
  const of = (look: LookName | 'mode'): string | undefined => {
    const by = isItem && look !== 'mode' ? lookBy(element, look) : undefined;
    const said = by === undefined ? null : comesTo(by, where);
    return said === null
      ? ((isItem ? slotIn(element, IN_ITEM[look] ?? '') : undefined) ?? inStyles(styles, look))
      : textOfValue(said);
  };
  const isOn = (look: LookName): boolean => of(look) === 'true';
  const boxes = [
    under(element, isItem ? penPath(element).replace(/\/?pen$/, '') || 'box' : 'box'),
    ...styles.map(one => childOf(one, 'box')),
  ].filter(one => one !== undefined);
  const shape = isItem && isShape(element);
  const pens = [under(element, penPath(element)), ...styles.map(one => childOf(one, 'pen'))];
  const lineOf = (side: (typeof SIDES)[number]): readonly [number, string] | undefined => {
    const among = shape ? pens : boxes.flatMap(one => [childOf(one, `${side}Pen`), childOf(one, 'pen')]);
    const said = (name: string): string | undefined => among.flatMap(one => (one && attributeOf(one, name)) ?? [])[0];
    const width = Number(said('lineWidth') ?? (shape ? 1 : 0));
    return width > 0 ? [width, colour(said('lineColor')) ?? colour(of('colour')) ?? '#000000'] : undefined;
  };
  const padOf = (side: string): number =>
    shape
      ? 0
      : Number(boxes.flatMap(one => attributeOf(one, `${side}Padding`) ?? attributeOf(one, 'padding') ?? [])[0] ?? 0) ||
        0;
  const align = (of('align') ?? '').toLowerCase();
  const valign = (of('valign') ?? '').toLowerCase();
  const isFilled =
    (of('mode') ?? (isItem && lookBy(element, 'fill') !== undefined ? 'Opaque' : '')) || (shape ? 'Opaque' : '');
  const fill = isFilled === 'Opaque' ? (colour(of('fill')) ?? '#FFFFFF') : undefined;
  return {
    ...PLAIN,
    font: of('font') ?? '',
    size: Number(of('size')) || 10,
    bold: isOn('bold'),
    italic: isOn('italic'),
    underline: isOn('underline'),
    colour: colour(of('colour')) ?? '#000000',
    ...(fill ? { fill } : {}),
    align: align === 'right' || align === 'center' ? align : 'left',
    valign: valign === 'middle' || valign === 'bottom' ? valign : 'top',
    pad: { left: padOf('left'), right: padOf('right'), top: padOf('top'), bottom: padOf('bottom') },
    lines: Object.fromEntries(
      SIDES.flatMap(side => {
        const line = lineOf(side);
        return line ? [[side, line]] : [];
      }),
    ),
  };
}
/** The pattern a text field writes its value in. */
export function patternOf(root: XmlElement, element: XmlElement, where: Where): string | undefined {
  const by = saidAt(element, 'patternExpression') ?? lookBy(element, 'format');
  return by
    ? textOfValue(comesTo(by, where))
    : (slotIn(element, 'pattern') ?? inStyles(stylesOf(root, slotIn(element, 'style'), where), 'format'));
}
