/* Writes the words and the look of items. */
import { MEASURED, isExpression, javaIn, quoted, splitOf } from '../expression';
import { type XmlElement, elementsOf, textOf } from '../../../../../libraries/library-xml/0.0.1/public';
import {
  type Edited,
  type Find,
  type ItemChange,
  type LookName,
  type Markup,
  attributeOf,
  childrenOf,
  saidAt,
  tag,
  under,
} from '../../../../../libraries/library-report/0.0.1/public';
import { scopesIn } from '../reading/read-jrxml';
import { MAIN, heldBy, typeOfClass } from '../reading/data';
import { VISIBLE, formIn, named, open, setItem, setSlot } from './edit';
import { java, pictureJava, sideOf } from '../markup-items';
import { STYLE_PROPERTY, imagePath, kindOf, penPath, propertiesOf, slotIn, textPath } from '../reading/dialect-items';
import { hexOf } from '../markup';
import { elementNamed, itemsOf } from '../reading/read-items';
import { textIn } from '../reading/read';
import { nonEmpty } from '../../../../../../core/platform/present';
import { membersIn } from '../../../../../../core/platform/fields';

/* ---- what is measured ------------------------------------------------------------------------------------------------------ */

const ASKED = new RegExp(String.raw`\$V\{(\w+)_(${Object.keys(MEASURED).join('|')})\}`, 'g');
export const isJava = (element: XmlElement): boolean =>
  /expression$/i.test(element.local) && !elementsOf(element).length;
export const everyOf = (element: XmlElement): XmlElement[] => [element, ...elementsOf(element).flatMap(everyOf)];
/** Declares the variables that are asked for by the names Plicea gives them, each in the data set it is asked in. */
export function declared(report: Markup): string {
  const { root } = report;
  const scopes = scopesIn(root);
  const wanted = new Map<string, readonly [scope: string, field: string, measure: string]>();
  for (const element of everyOf(root).filter(isJava)) {
    const scope = scopes.get(element) ?? MAIN;
    for (const [, field = '', measure = ''] of textOf(element).matchAll(ASKED)) {
      wanted.set(`${scope}/${field}/${measure}`, [scope, field, measure]);
    }
  }
  const seven = formIn(report) === 7;
  for (const [scope, field, measure] of wanted.values()) {
    const held: Find = at => heldBy(at, scope);
    const own = held(report.root);
    const from = childrenOf(own, 'field').find(one => attributeOf(one, 'name') === field);
    const name = `${field}_${measure}`;
    if (!from || childrenOf(own, 'variable').some(one => attributeOf(one, 'name') === name)) {
      continue;
    }
    const type = measure.endsWith('Count')
      ? 'java.lang.Integer'
      : measure === 'Sum' || measure === 'Average'
        ? 'java.lang.Double'
        : (attributeOf(from, 'class') ?? 'java.lang.String');
    report.insert(
      held,
      tag(
        'variable',
        { name, class: type, calculation: measure },
        java(seven ? 'expression' : 'variableExpression', `$F{${field}}`),
      ),
    );
  }
  return report.text;
}
/* the sections that stand below the rows, where what is measured has come to all of it */
const BELOW = /^(?:summary|lastPageFooter|groupFooter|noData)/;

/* ---- what an item looks like and says ---------------------------------------------------------------------------------------- */

const IN_ITEM: Readonly<Partial<Record<LookName, string>>> = {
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
};
/* Sets one property of the look of an item. */
export function setLook(report: Markup, key: string, look: LookName, asked: string | null): void {
  const element = report.find(named(key));
  const kind = kindOf(element) ?? '';
  const value = nonEmpty(asked) ?? null;
  if (look === 'lineColour' || look === 'lineWidth') {
    if (kind === 'table' || kind === 'spiderChart' || kind === 'component') {
      throw new Error('JasperReports draws no line around a table or a radar: put it on a rectangle.');
    }
    if (value !== null && isExpression(value)) {
      throw new Error('The line of an item is a fixed colour and width in a JasperReports report.');
    }
    const path = penPath(element);
    setSlot(
      report,
      named(key),
      [path, look === 'lineColour' ? 'lineColor' : 'lineWidth'],
      value && look === 'lineColour' ? hexOf(value) : value,
    );
    const pen = under(report.find(named(key)), path);
    if (value && look === 'lineColour' && pen && attributeOf(pen, 'lineWidth') === undefined) {
      setSlot(report, named(key), [path, 'lineWidth'], '1.0');
    }
    return;
  }
  const slot = IN_ITEM[look] ?? '';
  const property = STYLE_PROPERTY[look] ?? '';
  const by: Find = root => {
    const own = elementNamed(root, key);
    return (
      own && childrenOf(propertiesOf(own), 'propertyExpression').find(one => attributeOf(one, 'name') === property)
    );
  };
  report.remove(by);
  if (look === 'format' && kind !== 'textField') {
    return;
  }
  const fills = look === 'fill';
  if (value !== null && isExpression(value)) {
    setItem(report, key, slot, null);
    report.insert(
      root => {
        const own = elementNamed(root, key);
        return own && propertiesOf(own);
      },
      tag('propertyExpression', { name: property }, `<![CDATA[${javaIn(value)}]]>`),
    );
    if (fills) {
      setItem(report, key, 'mode', 'Opaque');
    }
    return;
  }
  const isColour = look === 'colour' || fills;
  setItem(
    report,
    key,
    slot,
    value === null ? null : isColour ? hexOf(value) : look === 'align' || look === 'valign' ? sideOf(value) : value,
  );
  if (fills) {
    setItem(
      report,
      key,
      'mode',
      value === null ? (['rectangle', 'ellipse'].includes(kind) ? 'Transparent' : null) : 'Opaque',
    );
  }
}
/* what a field has that a fixed text does not */
const OF_FIELD = [
  'textAdjust',
  'isStretchWithOverflow',
  'pattern',
  'isBlankWhenNull',
  'blankWhenNull',
  'evaluationTime',
  'evaluationGroup',
];
/* Gives an expression another field to read. */
export function renamed(report: Markup, find: Find, name: string): void {
  const element = report.find(find);
  if (element.close) {
    report.splice(element.close.start, element.close.end, `</${name}>`);
  }
  const start = element.tag.start + 1;
  report.splice(start, start + element.name.length, name);
}
/* Sets the words of a text, as a fixed text or as an expression. */
export function setWords(report: Markup, key: string, words: string): void {
  const find = named(key);
  const element = report.find(find);
  const kind = kindOf(element);
  if (kind !== 'staticText' && kind !== 'textField') {
    return;
  }
  const asked = isExpression(words) ? 'textField' : 'staticText';
  const plain =
    kind === 'staticText' ||
    asked === 'textField' ||
    (elementsOf(element).every(one => [...VISIBLE, 'textFieldExpression', 'expression'].includes(one.local)) &&
      element.attributes.every(one => element.local === 'element' || OF_FIELD.includes(one.name)));
  const next = plain ? asked : kind;
  if (next !== kind) {
    const seven = element.local === 'element';
    const own: Find = root => {
      const now = elementNamed(root, key);
      return now && elementsOf(now).find(one => ['text', 'expression', 'textFieldExpression'].includes(one.local));
    };
    if (own(report.root)) {
      renamed(report, own, next === 'staticText' ? 'text' : seven ? 'expression' : 'textFieldExpression');
    }
    if (next === 'staticText') {
      for (const one of OF_FIELD) {
        report.setAttribute(find, one, null);
      }
    }
    if (seven) {
      report.setAttribute(find, 'kind', next);
    } else {
      renamed(report, find, next);
    }
    if (next === 'textField') {
      report.setAttribute(find, 'textAdjust', 'StretchHeight');
      report.setAttribute(find, seven ? 'blankWhenNull' : 'isBlankWhenNull', 'true');
    }
  }
  report.setText(
    find,
    textPath(report.find(find)),
    next === 'textField' ? (isExpression(words) ? javaIn(words) : quoted(words)) : words,
    true,
  );
  timed(report, key, words);
}
/* a number is written as people read one: without a pattern JasperReports writes 120 as 120.0 */
export function patterned(report: Markup, isNew: (key: string) => boolean): void {
  const scopes = scopesIn(report.root);
  const all = itemsOf(report.root).filter(one => isNew(one.key) || (one.within !== undefined && isNew(one.within)));
  for (const { key, element } of all) {
    if (
      kindOf(element) !== 'textField' ||
      slotIn(element, 'pattern') !== undefined ||
      saidAt(element, 'patternExpression')
    ) {
      continue;
    }
    const split = splitOf(textIn(element));
    const field =
      split &&
      childrenOf(heldBy(report.root, scopes.get(element) ?? MAIN), 'field').find(
        one => attributeOf(one, 'name') === split.field,
      );
    const isNumber = field && typeOfClass(attributeOf(field, 'class')) === 'number';
    if (split && (isNumber || split.measure.endsWith('Count'))) {
      setItem(
        report,
        key,
        'pattern',
        /year|(?:^|_)id$|[a-z]Id$/i.test(split.field) && !split.measure ? '0' : '#,##0.###',
      );
    }
  }
}
/* what is measured over all rows is filled in at the end, wherever on the report it stands */
export function timed(report: Markup, key: string, words: string): void {
  const item = itemsOf(report.root).find(one => one.key === key);
  const now = item && slotIn(item.element, 'evaluationTime');
  if (item && !item.fixed && !now && !BELOW.test(item.section) && isExpression(words) && words.search(ASKED) >= 0) {
    setItem(report, key, 'evaluationTime', 'Report');
  }
}
/* Sets the words, the look or the name of items. */
export function set(text: string, keys: readonly string[], change: ItemChange): Edited {
  const report = open(text);
  const { text: words, name, source, ...looks } = change;
  for (const key of keys) {
    if (words !== undefined) {
      setWords(report, key, words);
      patterned(report, one => one === key);
    }
    for (const [look, value] of membersIn(looks)) {
      setLook(report, key, look, value);
    }
    if (source !== undefined) {
      report.setText(named(key), imagePath(report.find(named(key))), pictureJava(source), true);
    }
  }
  const [only] = keys;
  if (name !== undefined && only !== undefined) {
    if (itemsOf(report.root).some(one => one.key !== only && slotIn(one.element, 'key') === name)) {
      throw new Error(`The report has an item "${name}" already.`);
    }
    setItem(report, only, 'key', name || null);
  }
  return { text: declared(report), keys };
}
