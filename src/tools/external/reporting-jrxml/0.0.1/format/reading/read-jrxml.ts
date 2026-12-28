/* Reads a whole JRXML file as a report, and finds what is wrong in it. */
import { type XmlElement, elementsOf, readXml, textOf } from '../../../../../libraries/library-xml/0.0.1/public';
import {
  CHARTS,
  type Finding,
  type Item,
  type PageSize,
  type Parameter,
  type Report,
  type Section,
  attributeOf,
  childOf,
  childrenOf,
  partsOf,
  saidAt,
  under,
} from '../../../../../libraries/library-report/0.0.1/public';
import { ABOUT, MAIN, READER, dataSetsIn, heldBy, propertyOf, subsIn, typeOfClass } from './data';
import { NOTHING, itemsOf, tableIn, whole } from './read-items';
import { KINDS, chartTypeOf, imagePath, kindOf, slotIn } from './dialect-items';
import { chartIn, columnsOf, runOf, saysOf, textIn } from './read';
import { lookOf } from '../style';
import { bandOf, bandsIn, chartPaths } from './dialect';
import { readJava, splitOf, spoken } from '../expression';
import { nonEmpty } from '../../../../../../core/platform/present';

/** Whether a parameter is one a person is asked for. */
const isAsked = (one: XmlElement): boolean =>
  (attributeOf(one, 'isForPrompting') ?? attributeOf(one, 'forPrompting')) !== 'false' &&
  attributeOf(one, 'name') !== READER;
/** A report as the designer shows it, from the text of its file. */
export function readJrxml(text: string): Report {
  const document = readXml(text);
  const { root } = document;
  const faultOf = (message: string, line = 1, column = 1): Report => ({
    text,
    title: '',
    about: '',
    page: { width: 595, height: 842, left: 20, right: 20, top: 30, bottom: 30 },
    sections: [],
    items: new Map(),
    data: [],
    parameters: [],
    findings: [],
    fault: { severity: 'error', message, line, column },
  });
  if (document.fault) {
    return faultOf(document.fault.message, document.fault.line, document.fault.column);
  }
  if (root?.local !== 'jasperReport') {
    return faultOf(
      `The file is no JasperReports report: it starts with <${root?.name ?? ''}> rather than <jasperReport>.`,
    );
  }
  const findings: Finding[] = [];
  const says = (severity: Finding['severity'], message: string, at: XmlElement, item?: string): void => {
    findings.push({ severity, message, line: at.line, column: at.column, ...(item === undefined ? {} : { item }) });
  };
  const data = dataSetsIn(root);
  const known = new Set([...data.map(one => one.name), MAIN]);
  const items = new Map<string, Item>();
  const counts = new Map<string, number>();
  for (const { key, element, section, within, box, fixed, double } of itemsOf(root)) {
    const kind = kindOf(element) ?? 'component';
    const [itemKind, what] = KINDS[kind] ?? ['other', 'Component'];
    const chart = itemKind === 'chart' ? chartIn(element) : undefined;
    const called = chart
      ? `${CHARTS[chart.kind].label}${chart.kind === 'gauge' || chart.kind === 'thermometer' ? '' : ' chart'}`
      : what;
    const count = (counts.get(called) ?? 0) + 1;
    counts.set(called, count);
    const own = slotIn(element, 'key');
    const name = nonEmpty(own) ?? `${called} ${count}`;
    const said = itemKind === 'text' ? textIn(element) : undefined;
    const table = kind === 'table' ? tableIn(root, element) : undefined;
    const isBreak = kind === 'break';
    const unshown = itemKind === 'other' && !isBreak ? `${what} is kept in the file and not shown here.` : undefined;
    if (unshown) {
      says('warning', `${what} "${name}" is kept in the file, but Plicea does not show it.`, element, key);
    }
    if (double) {
      says(
        'warning',
        `"${name}" has the uuid of another item, so it cannot be linked. Give it one of its own.`,
        element,
        key,
      );
    }
    if (kind === 'chart' && chartTypeOf(element) === 'multiAxis') {
      says('warning', `"${name}" has several axes, of which Plicea shows none.`, element, key);
    }
    items.set(key, {
      key,
      kind: itemKind,
      name,
      what: called,
      section,
      ...(within === undefined ? {} : { within }),
      box,
      ...(said === undefined ? {} : { text: said, says: saysOf(said) }),
      look: lookOf(root, element),
      ...(chart ? { chart } : {}),
      ...(table ? { table } : {}),
      ...(itemKind === 'image' ? { source: pictureIn(saidAt(element, imagePath(element))) } : {}),
      ...(fixed ? { fixed: true } : {}),
      ...(unshown ? { unshown } : {}),
      line: element.line,
    });
    const asks = chart?.data ?? columnsOf(element)?.data;
    if (asks !== undefined && !known.has(asks)) {
      says('error', `"${name}" shows the data set "${asks}", which the report does not have.`, element, key);
    }
    const style = slotIn(element, 'style');
    if (
      style &&
      !childrenOf(root, 'style').some(one => attributeOf(one, 'name') === style) &&
      !childOf(root, 'template')
    ) {
      says('error', `"${name}" has the style "${style}", which the report does not have.`, element, key);
    }
  }
  const sections: Section[] = bandsIn(root).map(({ key, label, offered }) => ({
    key,
    label,
    height: offered ? 40 : Number(attributeOf(bandOf(root, key) ?? NOTHING, 'height')) || 0,
    ...(offered ? { offered } : {}),
  }));
  for (const set of data) {
    if (set.kept === 'query' && !set.sheet && (set.query?.text || set.fields.length)) {
      findings.push({
        severity: 'warning',
        message: `The rows of "${set.name}" are given by the program that makes the report. Give it sample rows in the view Table to see the report here.`,
        line: set.line,
        column: 1,
      });
    }
  }
  const type = attributeOf(root, 'whenNoDataType') ?? 'NoPages';
  if (!data.some(one => one.name === MAIN) && /^(?:NoPages|BlankPage)$/.test(type) && items.size) {
    says(
      'warning',
      'The report has no rows of its own, and JasperReports makes no pages of one. Set whenNoDataType="AllSectionsNoDetail" on <jasperReport> to have them made.',
      root,
    );
  }
  expressionsChecked(root, items, says);
  const page = {
    width: whole(root, 'pageWidth', 595),
    height: whole(root, 'pageHeight', 842),
    left: whole(root, 'leftMargin', 20),
    right: whole(root, 'rightMargin', 20),
    top: whole(root, 'topMargin', 30),
    bottom: whole(root, 'bottomMargin', 30),
  };
  roomChecked(root, page, sections, items, says);
  return {
    text,
    title: attributeOf(root, 'name') ?? '',
    about: propertyOf(root, ABOUT) ?? '',
    page,
    sections,
    items,
    data,
    parameters: childrenOf(root, 'parameter')
      .filter(isAsked)
      .map((one): Parameter => ({
        name: attributeOf(one, 'name') ?? '',
        type: typeOfClass(attributeOf(one, 'class')),
        prompt: saidAt(one, 'parameterDescription') ?? saidAt(one, 'description') ?? '',
        value: spoken(saidAt(one, 'defaultValueExpression')),
      })),
    findings,
  };
}

/* a picture that is written in the report: the bytes its expression makes an input stream of */
const BYTES = /Base64\s*\.\s*(?:getDecoder|getMimeDecoder)\s*\(\s*\)\s*\.\s*decode\s*\(/;
const TYPES: ReadonlyArray<readonly [start: string, type: string]> = [
  ['iVBOR', 'image/png'],
  ['/9j/', 'image/jpeg'],
  ['R0lG', 'image/gif'],
  ['Qk', 'image/bmp'],
  ['UklG', 'image/webp'],
  ['PHN2', 'image/svg+xml'],
  ['PD94', 'image/svg+xml'],
];
/** Where a picture is read from: an address, an expression, or, of one kept in the report, all of it as an address. */
export function pictureIn(said: string | undefined): string {
  const java = said ?? '';
  if (!BYTES.test(java)) {
    return spoken(java);
  }
  const bytes = [...java.matchAll(/"([A-Za-z0-9+/=\s]*)"/g)].map(one => one[1]).join('');
  const type = TYPES.find(([start]) => bytes.startsWith(start))?.[1] ?? 'image/png';
  return `data:${type};base64,${bytes}`;
}

/* the names every report knows without declaring them */
const VARIABLES = [
  'PAGE_NUMBER',
  'COLUMN_NUMBER',
  'REPORT_COUNT',
  'PAGE_COUNT',
  'COLUMN_COUNT',
  'MASTER_CURRENT_PAGE',
  'MASTER_TOTAL_PAGES',
  'ROW_NUMBER',
];
const PARAMETERS =
  /^(?:REPORT_|SORT_FIELDS$|FILTER$|IS_IGNORE_PAGINATION$|JASPER_REPORT$|SUBREPORT_DIR$|CSV_|JSON_|XML_)/;
/** The data set an element of the report is worked out in: that of the chart or the table it is in, or its own. */
export function scopesIn(root: XmlElement): Map<XmlElement, string> {
  const scopes = new Map<XmlElement, string>();
  const walk = (element: XmlElement, scope: string): void => {
    let own = scope;
    if (subsIn(root).includes(element)) {
      own = attributeOf(element, 'name') ?? '';
    } else if (kindOf(element) === 'chart' || kindOf(element) === 'spiderChart') {
      const paths = chartPaths(element);
      const data = under(element, paths.data);
      const run = under(element, paths.run);
      if (data && run) {
        scopes.set(data, runOf(run));
      }
    } else if (kindOf(element) === 'table') {
      own = columnsOf(element)?.data ?? scope;
    }
    own = scopes.get(element) ?? own;
    scopes.set(element, own);
    for (const one of elementsOf(element)) {
      /* what a run is given is worked out where it is run from */
      walk(one, one.local === 'datasetRun' ? scope : own);
    }
  };
  walk(root, MAIN);
  return scopes;
}
/* what reaches out of its section or off the page: JasperReports makes no report of it */
function roomChecked(
  root: XmlElement,
  page: PageSize,
  sections: readonly Section[],
  items: ReadonlyMap<string, Item>,
  says: (severity: Finding['severity'], message: string, at: XmlElement, item?: string) => void,
): void {
  const high = new Map(sections.filter(one => !one.offered).map(one => [one.key, one.height]));
  for (const { key, element } of itemsOf(root)) {
    const item = items.get(key);
    const room = high.get(item?.section ?? '');
    if (item && !item.within && room !== undefined && item.box.y + item.box.height > room) {
      says(
        'error',
        `"${item.name}" reaches below its section, which JasperReports refuses. Make the section higher or move it up.`,
        element,
        key,
      );
    }
  }
  const of = (key: string): number => high.get(key) ?? 0;
  const around = page.top + page.bottom;
  const always = around + of('pageHeader') + of('columnHeader') + of('columnFooter') + of('pageFooter');
  for (const { key, label, height } of sections.filter(one => !one.offered)) {
    const isAlone =
      ['background', 'summary', 'noData'].includes(key) ||
      (key === 'title' &&
        ['true'].includes(attributeOf(root, 'isTitleNewPage') ?? attributeOf(root, 'titleNewPage') ?? ''));
    const isBody = isAlone || key === 'title' || /^(?:detail|group)/.test(key);
    const needs = height + (isAlone ? around : always);
    if (isBody && needs > page.height) {
      says(
        'error',
        `The section "${label}" is ${needs - page.height} points too high for the page, which JasperReports refuses.`,
        bandOf(root, key) ?? root,
      );
    }
  }
}
function expressionsChecked(
  root: XmlElement,
  items: ReadonlyMap<string, Item>,
  says: (severity: Finding['severity'], message: string, at: XmlElement, item?: string) => void,
): void {
  const holds = new Map<XmlElement, string>();
  for (const one of itemsOf(root)) {
    holds.set(one.element, one.key);
  }
  const names = new Map<string, { fields: Set<string>; variables: Set<string>; parameters: Set<string> }>();
  const namesOf = (scope: string): { fields: Set<string>; variables: Set<string>; parameters: Set<string> } => {
    let found = names.get(scope);
    if (!found) {
      const held = heldBy(root, scope);
      const all = (local: string): string[] => childrenOf(held, local).map(one => attributeOf(one, 'name') ?? '');
      found = {
        fields: new Set(all('field')),
        variables: new Set([...VARIABLES, ...all('variable'), ...all('group').map(one => `${one}_COUNT`)]),
        parameters: new Set(all('parameter')),
      };
      names.set(scope, found);
    }
    return found;
  };
  const scopes = scopesIn(root);
  const walk = (element: XmlElement, item: string | undefined): void => {
    const own = holds.get(element) ?? item;
    if (/expression$/i.test(element.local) && !elementsOf(element).length) {
      const java = textOf(element).trim();
      const on = own === undefined ? '' : ` in "${items.get(own)?.name ?? own}"`;
      const scope = scopes.get(element) ?? MAIN;
      if (java && !BYTES.test(java)) {
        try {
          for (const one of partsOf(readJava(java))) {
            if (one.is !== 'ref') {
              continue;
            }
            const { fields, variables, parameters } = namesOf(scope);
            const among =
              one.of === 'field'
                ? fields
                : one.of === 'variable'
                  ? variables
                  : one.of === 'parameter'
                    ? parameters
                    : undefined;
            /* a text on the page reads the rows of the report itself, whatever other data sets there are */
            const other =
              scope === MAIN && ['field', 'variable'].includes(one.of)
                ? subsIn(root)
                    .map(held => attributeOf(held, 'name') ?? '')
                    .find(name => namesOf(name).fields.has(splitOf(`$V{${one.name}}`)?.field ?? one.name))
                : undefined;
            const hint = other
              ? ` The data set "${other}" has it, for a table or a chart: outside those a report reads the data set "${MAIN}".`
              : '';
            if (among && !among.has(one.name) && !(one.of === 'parameter' && PARAMETERS.test(one.name))) {
              says(
                'error',
                one.of === 'field'
                  ? `The data set "${scope}" has no field "${one.name}", which is asked for${on}.${hint}`
                  : `There is no ${one.of} "${one.name}", which is asked for${on}.${hint}`,
                element,
                own,
              );
            }
          }
        } catch (error) {
          /* what cannot be read here may still be good Java, which the program that makes the report reads */
          says('warning', `An expression${on} is not worked out here: ${(error as Error).message}`, element, own);
        }
      }
    }
    for (const one of elementsOf(element)) {
      walk(one, own);
    }
  };
  walk(root, undefined);
}
