/* The Properties of the report itself and of its sections. */
import type { Sheet } from './sheet';
import { type PropRow, type PropSheet, choice, numbered, typed } from '../../../../../core/client/portal/tool/kit';
import type { PageSize } from '../format/report';
import { CM, cm } from './properties';

/* ---- the sheets ------------------------------------------------------------------------------------------------------- */

const PAGES: ReadonlyArray<readonly [name: string, width: number, height: number]> = [
  ['A4', 595.28, 841.89],
  ['A3', 841.89, 1190.55],
  ['A5', 419.53, 595.28],
  ['Letter', 612, 792],
  ['Legal', 612, 1008],
  ['Screen 16:9', 960, 540],
];
/* The Properties of the report: its page and its data. */
export function reportSheet(sheet: Sheet): PropSheet {
  const { format, report, locked, sheets } = sheet;
  const { page } = report;
  const set = (change: Partial<PageSize>): void => {
    sheet.run(text => format.write.page(text, change));
  };
  const near = (a: number, b: number): boolean => Math.abs(a - b) < 2;
  const known = PAGES.find(
    ([, w, h]) => (near(w, page.width) && near(h, page.height)) || (near(h, page.width) && near(w, page.height)),
  );
  const across = page.width > page.height;
  const side = (label: string, name: keyof PageSize): PropRow => [
    label,
    numbered(
      cm(page[name]),
      value => {
        if (value !== '' && Number(value) >= 0) {
          set({ [name]: Number(value) * CM });
        }
      },
      locked,
      { min: 0, step: 0.5, unit: 'cm' },
    ),
  ];
  return {
    icon: 'chart',
    colour: 'blue',
    title: sheets.item.name,
    subtitle: 'The report itself',
    groups: [
      [
        'Report',
        [
          [
            'About',
            typed(
              report.about,
              value => {
                sheet.run(text => format.write.about(text, value));
              },
              locked,
              true,
            ),
          ],
          ['Data', report.data.map(one => one.name).join(', ') || 'None yet: add some in the view Table'],
        ],
      ],
      [
        'Page',
        [
          [
            'Size',
            choice(
              known?.[0] ?? '',
              [...(known ? [] : [['', 'Its own'] as const]), ...PAGES.map(([name]) => [name, name] as const)],
              name => {
                const found = PAGES.find(one => one[0] === name);
                if (found) {
                  const [, w, h] = found;
                  set(across === w > h ? { width: w, height: h } : { width: h, height: w });
                }
              },
              locked,
            ),
          ],
          [
            'Lies',
            choice(
              across ? 'across' : 'up',
              [
                ['up', 'Upright'],
                ['across', 'Across'],
              ],
              () => {
                set({ width: page.height, height: page.width });
              },
              locked,
            ),
          ],
          side('Width', 'width'),
          side('Height', 'height'),
        ],
      ],
      ['Margins', [side('Left', 'left'), side('Right', 'right'), side('Top', 'top'), side('Bottom', 'bottom')]],
      report.parameters.length > 0 && [
        'Parameters',
        report.parameters.map((one): PropRow => [
          one.prompt || one.name,
          typed(
            one.value,
            value => {
              sheet.run(text => format.write.parameter(text, one.name, { value }));
            },
            locked,
          ),
        ]),
      ],
    ],
  };
}
/* The Properties of a section. */
export function sectionSheet(sheet: Sheet, key: string): PropSheet | null {
  const { format, report, locked } = sheet;
  const section = report.sections.find(one => one.key === key);
  if (!section) {
    return null;
  }
  return {
    icon: 'chart',
    colour: 'blue',
    title: section.label,
    subtitle: 'A section of the report',
    groups: [
      [
        'Section',
        [
          [
            'Height',
            numbered(
              section.offered ? '' : cm(section.height),
              value => {
                if (Number(value) > 0) {
                  sheet.run(text => format.write.section(text, key, Number(value) * CM));
                }
              },
              locked,
              { min: 0, step: 0.1, unit: 'cm', hint: 'not there' },
            ),
          ],
          ['Holds', String([...report.items.values()].filter(one => one.section === key && !one.within).length)],
        ],
      ],
    ],
  };
}
