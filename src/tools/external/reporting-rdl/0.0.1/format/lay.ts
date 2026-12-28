/* A report definition laid out on its pages, with its data in it: the items of the body from the top down, each moved
   on by what grew above it, a table as many rows long as its groups and its rows make it, and every page with the
   header and the footer. What cannot be worked out shows as #Error, as a report server shows it, and is said. */
import { MOST_PAGES, type Strip } from './strips';
import {
  type Files,
  type Laid,
  PLAIN,
  type PageLaid,
  type Placed,
  type Report,
  type Value,
  attributeOf,
  childOf,
  colourOf,
  saidAt,
  shifted,
  under,
} from '../../../../libraries/library-report/0.0.1/public';
import { Layout } from './layout';
import { type XmlElement, elementsOf, readXml } from '../../../../libraries/library-xml/0.0.1/public';
import { BODY, FOOTER, HEADER, sectionIn } from './reading/read-items';
import { pointsOf } from './units';
import { everywhere, knownOf } from './rows';
import type { Known } from './functions';
import { plotted } from './plot';

/* the strips of a body on as many pages as they take: one that does not fit goes to the next, with what is below it */
function paged(strips: readonly Strip[], room: number): Placed[][] {
  const pages: Strip[][] = [[]];
  let from = 0;
  let extra = 0;
  for (const strip of [...strips].sort((a, b) => a.y - b.y)) {
    const top = strip.y - from + extra;
    const fits = top + strip.height <= room + 0.5;
    if ((!fits && top > 0.5) || (strip.breaks && strip.y > 0.5 && pages.at(-1)?.length)) {
      if (pages.length >= MOST_PAGES) {
        break;
      }
      pages.push([]);
      from = strip.y;
      extra = 0;
      if (strip.heads && (strip.headHeight ?? 0) < room / 2) {
        pages.at(-1)?.push({ y: 0, height: 0, placed: strip.heads, order: strip.order ?? 0 });
        extra = strip.headHeight ?? 0;
      }
    }
    pages.at(-1)?.push({ ...strip, placed: strip.placed.map(one => shifted(one, 0, extra - from)) });
  }
  return pages.map(page => Layout.stacked(page));
}

/** A report laid out on its pages. */
export function layRdl(report: Report, _files?: Files): Laid {
  const { root } = readXml(report.text);
  if (report.fault || !root) {
    return { pages: [], problems: [], cut: false };
  }
  const { page } = report;
  const sectionOf = (key: string): XmlElement | undefined => sectionIn(root, key);
  const high = (key: string): number => (sectionOf(key) ? (pointsOf(saidAt(sectionOf(key), 'Height')) ?? 0) : 0);
  const itemsIn = (key: string): XmlElement[] =>
    elementsOf(childOf(sectionOf(key), 'ReportItems') ?? { ...root, children: [] });
  const wide = page.width - page.left - page.right;
  const room = Math.max(36, page.height - page.top - page.bottom - high(HEADER) - high(FOOTER));
  const layout = new Layout(report, root, knownOf(report, new Map()));
  const body = paged(layout.flow(itemsIn(BODY), everywhere(layout.known), wide), room);
  const isOn = (key: string, at: number): boolean => {
    const element = sectionOf(key);
    const first = saidAt(element, 'PrintOnFirstPage')?.toLowerCase() !== 'false';
    const last = saidAt(element, 'PrintOnLastPage')?.toLowerCase() !== 'false';
    return !!element && (at > 0 || first || body.length === 1) && (at < body.length - 1 || last || body.length === 1);
  };
  const fill = colourOf(
    saidAt(under(root, 'ReportSections/ReportSection/Page') ?? childOf(root, 'Page'), 'Style/BackgroundColor'),
  );
  const pages = body.map((placed, at): PageLaid => {
    const globals = new Map<string, Value>([
      ['pagenumber', at + 1],
      ['totalpages', body.length],
    ]);
    const known: Known = {
      ...layout.known,
      globals: new Map([
        ...layout.known.globals,
        ...globals,
        ['overallpagenumber', at + 1],
        ['overalltotalpages', body.length],
      ]),
    };
    const own = new Layout(report, root, known);
    const strip = (key: string, y: number): Placed[] =>
      isOn(key, at)
        ? Layout.stacked(own.flow(itemsIn(key), everywhere(known), wide)).map(item => shifted(item, page.left, y))
        : [];
    const found = [
      ...(fill
        ? [
            {
              key: '',
              kind: 'box' as const,
              box: { x: 0, y: 0, width: page.width, height: page.height },
              look: { ...PLAIN, fill },
            },
          ]
        : []),
      ...strip(HEADER, page.top),
      ...placed.map(item => shifted(item, page.left, page.top + high(HEADER))),
      ...strip(FOOTER, page.height - page.bottom - high(FOOTER)),
    ];
    for (const [item, message] of own.problems) {
      layout.problems.set(item, message);
    }
    return { width: page.width, height: page.height, placed: found };
  });
  return {
    pages,
    problems: [...layout.problems].map(([item, message]) => ({ item, message })),
    cut: pages.length >= MOST_PAGES,
  };
}
/** What a chart shows where it is designed, of all the rows of its data set. */
export function chartShown(report: Report, key: string): ReturnType<typeof plotted> | undefined {
  const { root } = readXml(report.text);
  const said = report.items.get(key)?.chart;
  if (!root || !said) {
    return undefined;
  }
  const known = knownOf(report, new Map());
  const element = [HEADER, BODY, FOOTER]
    .map(one => sectionIn(root, one))
    .flatMap(one => (one ? found(one, key) : []))[0];
  const rows = known.rowsOf(said.data || (report.data[0]?.name ?? '')) ?? [];
  return element && plotted(element, said, { rows, region: rows, scopes: new Map([[said.data, rows]]), report: known });
}
const found = (element: XmlElement, key: string): XmlElement[] =>
  (element.local === 'Chart' || element.local === 'GaugePanel') && attributeOf(element, 'Name') === key
    ? [element]
    : elementsOf(element).flatMap(one => found(one, key));
