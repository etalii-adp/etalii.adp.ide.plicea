/* The values, styles and regions a report is laid out with. */
import {
  type Box,
  type Dressed,
  type Item,
  PLAIN,
  type Report,
  attributeOf,
  childOf,
  childrenOf,
  colourOf,
  saidAt,
  textOfValue,
} from '../../../../../libraries/library-report/0.0.1/public';
import type { XmlElement } from '../../../../../libraries/library-xml/0.0.1/public';
import type { Known, Where } from '../functions';
import { comesTo } from '../evaluate';
import { KINDS, runsOf, textIn } from '../reading/read-items';
import { pointsOf } from '../units';
import { filtered, shownAs, sorted } from '../rows';
import { sortsIn } from '../members';
import type { Strip } from '../strips';

/** The values, styles and regions a report is laid out with. */
export abstract class LayoutValues {
  abstract item(element: XmlElement, where: Where, at: Box, cell?: boolean): Strip[];
  readonly problems = new Map<string, string>();
  protected readonly items: ReadonlyMap<string, Item>;
  readonly report: Report;
  readonly root: XmlElement;
  readonly known: Known;
  constructor(report: Report, root: XmlElement, known: Known) {
    this.report = report;
    this.root = root;
    this.known = known;

    this.items = report.items;
  }
  protected says(item: string, error: unknown): void {
    if (!this.problems.has(item)) {
      this.problems.set(item, error instanceof Error ? error.message : String(error));
    }
  }
  /* a value of an item, or what is there instead where it cannot be worked out */
  protected try<T>(item: string, work: () => T, or: T): T {
    try {
      return work();
    } catch (error) {
      this.says(item, error);
      return or;
    }
  }
  protected style(
    key: string,
    among: ReadonlyArray<XmlElement | undefined>,
    where: Where,
  ): (name: string) => string | undefined {
    return name => {
      const said = among.map(one => saidAt(one, `Style/${name}`)).find(one => one !== undefined && one !== '');
      return said === undefined ? undefined : this.try(key, () => textOfValue(comesTo(said, where)), undefined);
    };
  }
  protected dressed(key: string, element: XmlElement, where: Where): Dressed {
    const [first] = runsOf(element);
    const style = this.style(key, [first?.run, first?.paragraph, element], where);
    const box = this.style(key, [element], where);
    const isText = element.local === 'Textbox';
    const lines: Partial<Record<'left' | 'right' | 'top' | 'bottom', readonly [number, string]>> = {};
    for (const side of ['Left', 'Right', 'Top', 'Bottom'] as const) {
      const of = (what: string): string | undefined => box(`${side}Border/${what}`) ?? box(`Border/${what}`);
      if ((of('Style') ?? 'None') !== 'None') {
        lines[side.toLowerCase() as 'left'] = [pointsOf(of('Width')) ?? 1, colourOf(of('Color')) ?? '#000000'];
      }
    }
    const weight = style('FontWeight') ?? '';
    const align = (style('TextAlign') ?? '').toLowerCase();
    const valign = (box('VerticalAlign') ?? '').toLowerCase();
    const pad = (side: string): number => pointsOf(box(`Padding${side}`)) ?? 0;
    const fill = colourOf(box('BackgroundColor'));
    return {
      ...PLAIN,
      font: style('FontFamily') ?? '',
      size: pointsOf(style('FontSize')) ?? 10,
      bold: /bold/i.test(weight) || Number(weight) >= 600,
      italic: /italic/i.test(style('FontStyle') ?? ''),
      underline: /underline/i.test(style('TextDecoration') ?? ''),
      colour: colourOf(style('Color')) ?? '#000000',
      ...(fill ? { fill } : {}),
      align: align === 'right' || align === 'center' ? align : 'left',
      valign: valign === 'middle' || valign === 'bottom' ? valign : 'top',
      pad: isText ? { left: pad('Left'), right: pad('Right'), top: pad('Top'), bottom: pad('Bottom') } : PLAIN.pad,
      lines,
    };
  }
  /* what a text box says: its parts one after another, a line for each paragraph; a number goes to the right where the
     report says nothing */
  protected said(element: XmlElement, where: Where): { text: string; number: boolean } {
    const old = childOf(element, 'Value');
    const parts = old
      ? [[{ value: textIn(element), format: saidAt(element, 'Style/Format') }]]
      : childrenOf(childOf(element, 'Paragraphs'), 'Paragraph').map(paragraph =>
          childrenOf(childOf(paragraph, 'TextRuns'), 'TextRun').map(run => ({
            value: saidAt(run, 'Value') ?? '',
            format: saidAt(run, 'Style/Format') ?? saidAt(element, 'Style/Format'),
          })),
        );
    const only = parts.length === 1 && parts[0]?.length === 1 ? parts[0][0] : undefined;
    return {
      text: parts.map(line => line.map(one => shownAs(one.value, where, one.format)).join('')).join('\n'),
      number: !!only && typeof comesTo(only.value, where) === 'number',
    };
  }
  /* where the rows of a data region come from: its own data set, or those of what it is in */
  protected region(element: XmlElement, where: Where): Where {
    const name = saidAt(element, 'DataSetName');
    const [only] = this.report.data;
    const all =
      name && !(where.rows.length && where.scopes.has(name))
        ? this.known.rowsOf(name)
        : where.rows.length || !only
          ? where.rows
          : this.known.rowsOf(only.name);
    const own = attributeOf(element, 'Name') ?? '';
    const rows = sorted(filtered(all ?? [], childOf(element, 'Filters'), where), sortsIn(element), where);
    return {
      rows,
      region: rows,
      scopes: new Map([...where.scopes, ...(name ? [[name, all ?? []] as const] : []), [own, rows]]),
      report: this.known,
    };
  }
  /* some items in a box, from the top down: what is below something that grew moves on with it */
  flow(items: readonly XmlElement[], where: Where, width: number): Strip[] {
    const done: Array<{ end: number; grown: number }> = [];
    const strips: Strip[] = [];
    const placed = items
      .filter(one => KINDS[one.local])
      .map(one => ({
        one,
        top: pointsOf(saidAt(one, 'Top')) ?? 0,
        high: Math.abs(pointsOf(saidAt(one, 'Height')) ?? 0),
      }))
      .map((entry, at) => ({ ...entry, at, z: Number(saidAt(entry.one, 'ZIndex')) || 0 }))
      .sort((a, b) => a.top - b.top || a.at - b.at);
    const order = new Map([...placed].sort((a, b) => a.z - b.z || a.at - b.at).map((entry, at) => [entry, at]));
    for (const entry of placed) {
      const { one, top, high } = entry;
      const moved = Math.max(0, ...done.filter(before => before.end <= top + 0.5).map(before => before.grown));
      const own = this.item(one, where, { x: pointsOf(saidAt(one, 'Left')) ?? 0, y: top + moved, width, height: high });
      const end = Math.max(top + moved, ...own.map(strip => strip.y + strip.height));
      done.push({ end: top + high, grown: own.length ? end - (top + high) : moved - high });
      strips.push(...own.map(strip => ({ ...strip, order: order.get(entry) ?? 0 })));
    }
    return strips;
  }
  protected hasAlign(element: XmlElement): boolean {
    const [first] = runsOf(element);
    const said = saidAt(first?.paragraph, 'Style/TextAlign') ?? saidAt(element, 'Style/TextAlign') ?? 'General';
    return !/^(?:General|Default)?$/.test(said);
  }
  protected picture(element: XmlElement, where: Where): string | undefined {
    const value = textOfValue(comesTo(saidAt(element, 'Value'), where));
    if (saidAt(element, 'Source') !== 'Embedded') {
      return value || undefined;
    }
    const kept = childrenOf(childOf(this.root, 'EmbeddedImages'), 'EmbeddedImage').find(
      one => attributeOf(one, 'Name') === value,
    );
    const bytes = saidAt(kept, 'ImageData')?.replace(/\s+/g, '');
    return bytes ? `data:${saidAt(kept, 'MIMEType') ?? 'image/png'};base64,${bytes}` : undefined;
  }
}
