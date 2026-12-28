/* What the plane of the report designer shows, worked out from the text of the report: its pages with the data in them
   (Preview), or its sections one under another with each item once, as it is designed (Design). All of it is measured in
   points, from the corner of the plane; the template (opened.tsx) draws it larger. */
import { perhaps } from '../../../../../core/platform/present';
import { mainSectionOf } from '../format/compose';
import type { ChartData } from '../chart/data';
import { PLAIN, placedText, shifted, colourOf } from '../layout/dress';
import type { Files, ReportFormat } from '../format/format';
import type { Box, Dressed, Item, Laid, Look, Placed, Report } from '../format/report';

export type Mode = 'preview' | 'design';
/* a page, or a section of the design: where it is, and what it is called */
export interface Sheet {
  readonly box: Box;
  /* where what lies on it starts: the corner of the section, or of the page */
  readonly origin: { readonly x: number; readonly y: number };
  readonly section?: string;
  readonly label?: string;
  readonly offered?: boolean;
}
/* something drawn, with the item it is of */
export type Mark = Placed;
export interface Scene {
  readonly mode: Mode;
  readonly report: Report;
  readonly width: number;
  readonly height: number;
  readonly sheets: readonly Sheet[];
  readonly marks: readonly Mark[];
  /* where the items are: each once in the design, and as often as they are on the pages in the preview */
  readonly spots: ReadonlyArray<{ readonly key: string; readonly box: Box }>;
  readonly problems: Laid['problems'];
  /* what is said below the pages, where not all of them are shown */
  readonly more?: string;
}

const GAP = 22;
const LABEL = 15;
/* no more pages than this are drawn at once */
const MOST = 40;

const numberIn = (said: string | undefined): number | undefined => {
  const found = /^(-?[\d.]+)\s*(pt|px|in|cm|mm)?$/i.exec(said?.trim() ?? '');
  const by = { pt: 1, px: 1, in: 72, cm: 72 / 2.54, mm: 72 / 25.4 }[(found?.[2] ?? 'pt').toLowerCase() as 'pt'];
  return found ? Number(found[1]) * (perhaps(by) ?? 1) : undefined;
};
/** What a look comes to where nothing is worked out: the values it says, and what is usual where it holds expressions. */
export function dressed(look: Look): Dressed {
  const align = look.align?.toLowerCase();
  const valign = look.valign?.toLowerCase();
  const fill = colourOf(look.fill);
  const wide = numberIn(look.lineWidth) ?? (look.lineColour ? 1 : 0);
  const line = [wide, colourOf(look.lineColour) ?? '#000000'] as const;
  return {
    ...PLAIN,
    font: look.font ?? '',
    size: numberIn(look.size) ?? 10,
    bold: look.bold === true,
    italic: look.italic === true,
    underline: look.underline === true,
    colour: colourOf(look.colour) ?? '#000000',
    ...(fill ? { fill } : {}),
    align: align === 'right' || align === 'center' ? align : 'left',
    valign: valign === 'middle' || valign === 'bottom' ? valign : 'top',
    pad: { left: 2, right: 2, top: 2, bottom: 2 },
    lines: wide > 0 ? { left: line, right: line, top: line, bottom: line } : {},
  };
}
function designed(format: ReportFormat, report: Report, item: Item, files: Files): Placed {
  const { key, box } = item;
  const look = dressed(item.look);
  switch (item.kind) {
    case 'text':
      return placedText(key, item.says ?? item.text ?? '', box, look, false);
    case 'chart': {
      let chart: ChartData | undefined;
      let why = '';
      try {
        chart = format.chartOf(report, item, files);
      } catch (error) {
        why = error instanceof Error ? error.message : String(error);
      }
      return chart ? { key, kind: 'chart', box, look, chart } : { key, kind: 'note', box, look, lines: [why] };
    }
    case 'line': {
      const line = look.lines.top ?? ([1, colourOf(item.look.lineColour) ?? '#000000'] as const);
      return { key, kind: 'line', box, look: { ...look, lines: { top: line } } };
    }
    case 'image':
      return { key, kind: 'image', box, look, ...(item.source ? { source: item.source } : {}) };
    case 'other':
      return { key, kind: 'note', box, look, lines: [item.unshown ?? item.what] };
    case 'table':
    case 'box':
    case 'ellipse':
      return { key, kind: item.kind === 'ellipse' ? 'ellipse' : 'box', box, look };
  }
}
function design(format: ReportFormat, report: Report, files: Files): Scene {
  const { page } = report;
  const sheets: Sheet[] = [];
  let y = 0;
  for (const section of report.sections) {
    sheets.push({
      box: { x: 0, y: y + LABEL, width: page.width, height: section.height },
      origin: { x: page.left, y: y + LABEL },
      section: section.key,
      label: section.label,
      ...(section.offered ? { offered: true } : {}),
    });
    y += LABEL + section.height + 6;
  }
  const from = new Map(sheets.map(one => [one.section, one.origin]));
  const marks = [...report.items.values()].flatMap(item => {
    const at = from.get(item.section);
    return at ? [shifted(designed(format, report, item, files), at.x, at.y)] : [];
  });
  return {
    mode: 'design',
    report,
    width: page.width,
    height: Math.max(y, 100),
    sheets,
    marks,
    spots: marks.map(({ key, box }) => ({ key, box })),
    problems: [],
  };
}
function preview(format: ReportFormat, report: Report, files: Files): Scene {
  const laid = format.lay(report, files);
  const sheets: Sheet[] = [];
  const marks: Mark[] = [];
  const spots: Array<{ key: string; box: Box }> = [];
  let y = 0;
  let width = 0;
  for (const page of laid.pages.slice(0, MOST)) {
    const from = y;
    sheets.push({ box: { x: 0, y, width: page.width, height: page.height }, origin: { x: 0, y } });
    width = Math.max(width, page.width);
    const own = page.placed.map(one => shifted(one, 0, from));
    marks.push(...own);
    spots.push(...spotsOf(report, own));
    y += page.height + GAP;
  }
  return {
    mode: 'preview',
    report,
    width: width || report.page.width,
    height: Math.max(y - GAP, 100),
    sheets,
    marks,
    spots,
    problems: laid.problems,
    ...(laid.pages.length > MOST || laid.cut
      ? {
          more: `The first ${Math.min(MOST, laid.pages.length)} pages are shown; the report has ${laid.cut ? 'more than ' : ''}${laid.pages.length}.`,
        }
      : {}),
  };
}
/* where the items are on a page: what is placed of each, and of a table all its cells together */
function spotsOf(report: Report, placed: readonly Placed[]): Array<{ key: string; box: Box }> {
  const around = new Map<string, Box>();
  const spots: Array<{ key: string; box: Box }> = [];
  for (const { key, box } of placed) {
    if (!key) {
      continue;
    }
    const item = report.items.get(key);
    for (let up = item?.within; up; up = report.items.get(up)?.within) {
      if (report.items.get(up)?.kind === 'table') {
        around.set(up, joinedBox(around.get(up), box));
      }
    }
    if (item?.kind === 'table') {
      around.set(key, joinedBox(around.get(key), box));
    } else {
      spots.push({ key, box });
    }
  }
  return [...[...around].map(([key, box]) => ({ key, box })), ...spots];
}
/** The box around two, or the one there is. */
export function joinedBox(a: Box | undefined, b: Box): Box {
  if (!a) {
    return b;
  }
  const [x, y] = [Math.min(a.x, b.x), Math.min(a.y, b.y)];
  return {
    x,
    y,
    width: Math.max(a.x + a.width, b.x + b.width) - x,
    height: Math.max(a.y + a.height, b.y + b.height) - y,
  };
}

/* the last few that were made, as a tab that shows and the sheet beside it ask for the same */
const made: Array<{
  format: ReportFormat;
  text: string;
  mode: Mode;
  read: Map<string, string | undefined | null>;
  scene: Scene;
}> = [];
/** The scene of a report as it is now; made anew only where its text or a file it reads is another. */
export function sceneOf(format: ReportFormat, text: string, mode: Mode, files: Files): Scene {
  const found = made.find(
    one =>
      one.format === format &&
      one.text === text &&
      one.mode === mode &&
      [...one.read].every(([path, was]) => files(path) === was),
  );
  if (found) {
    return found.scene;
  }
  const read = new Map<string, string | undefined | null>();
  const asked: Files = path => {
    const file = files(path);
    read.set(path, file);
    return file;
  };
  const report = readOf(format, text);
  const scene = mode === 'design' ? design(format, report, asked) : preview(format, report, asked);
  made.unshift({ format, text, mode, read, scene });
  made.length = Math.min(made.length, 6);
  return scene;
}
const kept: Array<{ format: ReportFormat; report: Report }> = [];
/** A report as it is read from its text; read again only where the text is another. */
export function readOf(format: ReportFormat, text: string): Report {
  const found = kept.find(one => one.format === format && one.report.text === text);
  if (found) {
    return found.report;
  }
  const report = format.read(text);
  kept.unshift({ format, report });
  kept.length = Math.min(kept.length, 6);
  return report;
}
/** The item a pointer drags for one that is chosen: a cell of a table moves its table. */
export function movable(report: Report, key: string): string {
  let item = report.items.get(key);
  while (item?.fixed && item.within) {
    item = report.items.get(item.within);
  }
  return item?.key ?? key;
}
/** Where on a section a place of the plane is, for something that is put there. */
export function placeIn(
  scene: Scene,
  at: { readonly x: number; readonly y: number },
): { section: string; x: number; y: number } | undefined {
  const { report } = scene;
  if (scene.mode === 'design') {
    const sheet = scene.sheets.find(one => at.y <= one.box.y + one.box.height + 3) ?? scene.sheets.at(-1);
    return sheet?.section === undefined
      ? undefined
      : { section: sheet.section, x: at.x - sheet.origin.x, y: Math.max(0, at.y - sheet.origin.y) };
  }
  const body = mainSectionOf(report);
  const page = scene.sheets.find(one => at.y <= one.box.y + one.box.height) ?? scene.sheets[0];
  /* what grew on the pages moved what is below it: a place is as far under what is above it as it is on the page */
  const above = scene.spots
    .filter(spot => {
      const item = report.items.get(spot.key);
      return !!item && !item.within && item.section === body && page && spot.box.y >= page.box.y && spot.box.y <= at.y;
    })
    .sort((a, b) => b.box.y - a.box.y)[0];
  const item = above && report.items.get(above.key);
  return {
    section: body,
    x: at.x - report.page.left,
    y: Math.max(0, item ? item.box.y + at.y - above.box.y : at.y - (page?.box.y ?? 0) - report.page.top),
  };
}
