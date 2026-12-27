/* Adds, places, removes, orders and copies items, and writes the page and its sections. */
import {
  type Box,
  type Edited,
  type Find,
  type ItemChange,
  type LookName,
  type Markup,
  type NewItem,
  type Ordering,
  type PageSize,
  allOf,
  attributeOf,
  childOf,
  childrenOf,
  escapedName,
  markupOf,
  moved,
  said,
  saidAt,
  tag,
  under,
} from '../../../../libraries/library-report/0.0.1/public';
import { holds, named, open, penOf, placeOf, sectionOf, setLook } from './edit';
import { type Pen, textbox } from './markup';
import { chartMarkup, tableMarkup } from './markup-regions';
import { elementNamed, readRdl } from './read-rdl';
import { lengthOf, pointsOf } from './units';
import { type XmlElement, elementsOf, readXml } from '../../../../libraries/library-xml/0.0.1/public';
import { BODY, KINDS, partOf, sectionIn } from './read-items';
import { setWords } from './write-regions';

/* ---- where things are ---------------------------------------------------------------------------------------------------- */

function addMarkup(report: Markup, section: string, markup: string): void {
  report.insert(report.reach(sectionOf(section), 'ReportItems'), markup);
}
/* Adds a new item to a section. */
export function add(text: string, section: string, what: NewItem, box: Box): Edited {
  const report = open(text);
  const pen = penOf(text);
  const place = placeOf(pen, box);
  const name = pen.name(
    {
      text: 'Textbox1',
      chart: 'Chart1',
      table: 'Table1',
      image: 'Image1',
      line: 'Line1',
      box: 'Rectangle1',
      ellipse: 'Rectangle1',
    }[what.kind],
  );
  const border = tag('Border', {}, said('Color', '#8a919e'), said('Style', 'Solid'), said('Width', '1pt'));
  const made = (): string => {
    switch (what.kind) {
      case 'text':
        return textbox(name, what.text, {}, ...place);
      case 'chart':
        return chartMarkup(pen, name, what.chart, ...place);
      case 'table':
        return tableMarkup(pen, name, what.table, ...place);
      case 'line':
        return tag('Line', { Name: name }, ...place, tag('Style', {}, border));
      case 'image':
        return tag(
          'Image',
          { Name: name },
          ...picture(report, what.source),
          said('Sizing', 'FitProportional'),
          ...place,
          tag('Style', {}),
        );
      case 'box':
        return tag('Rectangle', { Name: name }, tag('ReportItems', {}), ...place, tag('Style', {}, border));
      case 'ellipse':
        throw new Error('A report definition has no ellipses.');
      default:
        return what satisfies never;
    }
  };
  const markup = made();
  holds(report, section, box, pen);
  addMarkup(report, section, markup);
  if (what.kind === 'text') {
    for (const [look, value] of Object.entries(what.look ?? {}) as Array<[LookName, string]>) {
      setLook(report, name, look, value);
    }
  }
  return { text: report.text, keys: [name] };
}
/* where a picture is read from: one that is written as data is kept in the report itself */
function picture(report: Markup, source: string): string[] {
  const data = /^data:(image\/[\w.+-]+);base64,(.*)$/s.exec(source);
  if (!data) {
    return [said('Source', 'External'), said('Value', source)];
  }
  const [, type = 'image/png', bytes = ''] = data;
  if (!/^image\/(?:png|jpeg|gif|bmp|x-png)$/.test(type)) {
    throw new Error('A report definition keeps pictures of the types PNG, JPEG, GIF and BMP.');
  }
  const kept = childrenOf(childOf(report.root, 'EmbeddedImages'), 'EmbeddedImage');
  const same = kept.find(one => saidAt(one, 'ImageData')?.replace(/\s+/g, '') === bytes);
  let name = same && attributeOf(same, 'Name');
  if (!name) {
    const taken = new Set(kept.map(one => attributeOf(one, 'Name')));
    name = 'Picture1';
    for (let at = 2; taken.has(name); at++) {
      name = `Picture${at}`;
    }
    report.insert(
      report.reach(root => root, 'EmbeddedImages'),
      tag('EmbeddedImage', { Name: name }, said('MIMEType', type), said('ImageData', bytes)),
    );
  }
  return [said('Source', 'Embedded'), said('Value', name), said('MIMEType', type)];
}

/* the corner of what holds an item, from the corner of its section */
function cornerOf(report: Markup, key: string): { x: number; y: number } {
  const items = readRdl(report.text).items;
  const within = items.get(items.get(key)?.within ?? '');
  return within ? { x: within.box.x, y: within.box.y } : { x: 0, y: 0 };
}
/* Puts one item in its place, in its section or another. */
export function placeOne(
  report: Markup,
  key: string,
  to: { readonly box: Box; readonly section: string },
  pen: Pen,
): void {
  const item = readRdl(report.text).items.get(key);
  if (!item || item.fixed) {
    return;
  }
  if (to.section !== item.section) {
    const markup = markupOf(report.text, report.find(named(key)));
    holds(report, to.section, to.box, pen);
    report.remove(named(key));
    addMarkup(report, to.section, markup);
  } else {
    holds(report, to.section, to.box, pen);
  }
  const corner = cornerOf(report, key);
  const element = report.find(named(key));
  const signed = (name: string, size: number): number => ((pointsOf(saidAt(element, name)) ?? 0) < 0 ? -size : size);
  const [width, height] = [signed('Width', to.box.width), signed('Height', to.box.height)];
  const next: ReadonlyArray<readonly [string, number]> = [
    ['Top', Math.max(0, to.box.y - corner.y + (height < 0 ? to.box.height : 0))],
    ['Left', Math.max(0, to.box.x - corner.x + (width < 0 ? to.box.width : 0))],
    ['Height', height],
    ['Width', width],
  ];
  if (element.local === 'Tablix' && Math.abs(to.box.width - item.box.width) > 0.05) {
    /* a table made wider or narrower: each column in the same part of it */
    const by = to.box.width / (item.box.width || 1);
    grownColumns(report, key, by);
  }
  for (const [name, value] of next) {
    if (Math.abs((pointsOf(saidAt(report.find(named(key)), name)) ?? 0) - value) > 0.01) {
      report.setText(named(key), name, pen.length(value));
    }
  }
}
function grownColumns(report: Markup, key: string, by: number): void {
  const unit = penOf(report.text).unit;
  const at = 'TablixBody/TablixColumns';
  childrenOf(under(report.find(named(key)), at), 'TablixColumn').forEach((one, index) => {
    const wide = pointsOf(saidAt(one, 'Width')) ?? 72;
    report.setText(
      root => childrenOf(under(elementNamed(root, key), at), 'TablixColumn')[index],
      'Width',
      lengthOf(wide * by, unit),
    );
  });
}
/* the items that are asked for, without those in another of them and the cells of tables, which go with their table */
function outermost(text: string, keys: readonly string[]): string[] {
  const { items } = readRdl(text);
  const among = new Set(keys);
  const inside = (key: string | undefined): boolean => !!key && (among.has(key) || inside(items.get(key)?.within));
  return [...among].filter(key => {
    const item = items.get(key);
    return item && !item.fixed && !inside(item.within);
  });
}
/* Takes items out of the report. */
export function remove(text: string, keys: readonly string[]): string {
  const report = open(text);
  for (const key of outermost(text, keys)) {
    const parent: Find = root =>
      allOf(root).find(one => one.local === 'ReportItems' && elementsOf(one).includes(elementNamed(root, key) ?? one));
    const own = parent(report.root);
    /* the last item of a section takes the empty list with it, which the schema does not allow */
    report.remove(own && elementsOf(own).length === 1 ? parent : named(key));
  }
  return report.text;
}
/* Puts items in front of others or behind them. */
export function order(text: string, keys: readonly string[], to: Ordering): string {
  const report = open(text);
  const model = readRdl(text);
  const moving = new Set(outermost(text, keys));
  const [first] = [...moving].flatMap(key => model.items.get(key) ?? []);
  const beside = [...model.items.values()].filter(one => one.section === first?.section && one.within === first.within);
  const all = beside.map(one => one.key);
  const next = moved(all, moving, to);
  next.forEach((key, at) => {
    const now = saidAt(elementNamed(report.root, key), 'ZIndex');
    if (Number(now ?? 0) !== at) {
      report.setText(named(key), 'ZIndex', at ? String(at) : null);
    }
  });
  return report.text;
}
export const copied = (text: string, keys: readonly string[]): string[] => {
  const { items } = readRdl(text);
  const { root } = readXml(text);
  return outermost(text, keys).flatMap(key => {
    const element = root && elementNamed(root, key);
    const box = items.get(key)?.box;
    if (!element || !box) {
      return [];
    }
    /* from the corner of its section, whatever held it */
    const copy = open(`<Report>${markupOf(text, element)}</Report>`);
    const pen = penOf(text);
    copy.setText(named(attributeOf(element, 'Name') ?? key), 'Top', pen.length(box.y));
    copy.setText(named(attributeOf(element, 'Name') ?? key), 'Left', pen.length(box.x));
    return [copy.text.slice('<Report>'.length, -'</Report>'.length)];
  });
};
/* Puts copied items in a section. */
export function pasted(
  text: string,
  section: string,
  copies: readonly string[],
  by: { readonly x: number; readonly y: number },
): Edited {
  const report = open(text);
  const pen = penOf(text);
  const keys = copies.map(markup => {
    const copy = open(`<Report>${markup}</Report>`);
    const names = (root: XmlElement): XmlElement[] =>
      allOf(root).filter(one => KINDS[one.local] || one.local === 'Group');
    names(copy.root).forEach((one, at) => {
      copy.setAttribute(root => names(root)[at], 'Name', pen.name(attributeOf(one, 'Name') ?? one.local));
    });
    const top: Find = root => elementsOf(root)[0];
    const at = (name: string): number => pointsOf(saidAt(top(copy.root), name)) ?? 0;
    const box = {
      x: Math.max(0, at('Left') + by.x),
      y: Math.max(0, at('Top') + by.y),
      width: Math.abs(at('Width')),
      height: Math.abs(at('Height')),
    };
    copy.setText(top, 'Top', pen.length(box.y));
    copy.setText(top, 'Left', pen.length(box.x));
    copy.setText(top, 'ZIndex', null);
    holds(report, section, box, pen);
    const last =
      (sectionIn(report.root, section) &&
        childrenOf(sectionIn(report.root, section), 'ReportItems').flatMap(elementsOf)) ??
      [];
    const front = Math.max(0, ...last.map(one => Number(saidAt(one, 'ZIndex')) || 0));
    if (front) {
      copy.setText(top, 'ZIndex', String(front + 1));
    }
    addMarkup(report, section, copy.text.slice('<Report>'.length, -'</Report>'.length));
    return attributeOf(top(copy.root) ?? copy.root, 'Name') ?? '';
  });
  return { text: report.text, keys };
}

/* Sets the words, the look or the name of items. */
export function set(text: string, keys: readonly string[], change: ItemChange): Edited {
  const report = open(text);
  const { text: words, name, source, ...looks } = change;
  let kept = [...keys];
  for (const key of keys) {
    for (const [look, value] of Object.entries(looks) as Array<[LookName, string | null]>) {
      setLook(report, key, look, value);
    }
    if (words !== undefined) {
      setWords(report, key, words);
    }
    if (source !== undefined) {
      const fresh = picture(report, source);
      for (const one of ['Source', 'Value', 'MIMEType']) {
        report.remove(root => childOf(elementNamed(root, key), one));
      }
      for (const markup of fresh) {
        report.insert(named(key), markup);
      }
    }
  }
  const [only] = keys;
  if (name !== undefined && only !== undefined && name !== only) {
    if (!/^[A-Za-z_]\w*$/.test(name)) {
      throw new Error('The name of an item is made of letters, digits and _, and starts with a letter.');
    }
    if (elementNamed(report.root, name)) {
      throw new Error(`The report has an item "${name}" already.`);
    }
    report.setAttribute(named(only), 'Name', name);
    /* what asks for it by its name goes with it */
    const own = escapedName(only);
    const asks = new RegExp(String.raw`(ReportItems!)${own}(?!\w)|(&quot;|")${own}(?=(?:&quot;|")\s*\))`, 'g');
    const next = report.text.replace(asks, (_, item?: string, quote?: string) => (item ?? quote ?? '') + name);
    if (next !== report.text) {
      report.splice(0, report.text.length, next);
    }
    kept = [name];
  }
  return { text: report.text, keys: kept };
}

/* ---- the page, the sections and the data --------------------------------------------------------------------------------- */

const PAGE: Readonly<Record<keyof PageSize, string>> = {
  width: 'PageWidth',
  height: 'PageHeight',
  left: 'LeftMargin',
  right: 'RightMargin',
  top: 'TopMargin',
  bottom: 'BottomMargin',
};
/* Sets the size and the margins of the page. */
export function page(text: string, change: Partial<PageSize>): string {
  const report = open(text);
  const pen = penOf(text);
  const older = !childOf(partOf(report.root), 'Page') && !!childOf(partOf(report.root), 'PageWidth');
  for (const [name, value] of Object.entries(change) as Array<[keyof PageSize, number]>) {
    if (older) {
      report.setText(partOf, PAGE[name], pen.length(value));
    } else {
      report.setText(partOf, `Page/${PAGE[name]}`, pen.length(value));
    }
  }
  return report.text;
}
/* Sets the height of a section. */
export function section(text: string, key: string, height: number): string {
  const report = open(text);
  const pen = penOf(text);
  if (height <= 0 && key !== BODY) {
    report.remove(sectionOf(key));
    return report.text;
  }
  if (!sectionIn(report.root, key)) {
    holds(report, key, { x: 0, y: 0, width: 0, height }, pen);
    report.remove(root => childOf(sectionIn(root, key), 'ReportItems'));
  }
  const least = [...readRdl(report.text).items.values()]
    .filter(one => one.section === key && !one.within)
    .reduce((most, one) => Math.max(most, one.box.y + one.box.height), 0);
  report.setText(sectionOf(key), 'Height', pen.length(Math.max(height, least, 1)));
  return report.text;
}
