/* What a new theme starts with: a plain theme in dark text on white, to make your own. */
import type { FormDocument } from '../../../../base/library-designers/0.0.1/disk/public';

export const newExampleFile = (): FormDocument => ({
  sections: [
    [
      'Colors',
      [
        ['Brand', 'mono', '#2563EB'],
        ['Surface', 'mono', '#FFFFFF'],
        ['Text', 'mono', '#1F2937'],
      ],
    ],
    [
      'Type',
      [
        ['Heading font', 'text', 'system-ui'],
        ['Body font', 'text', 'system-ui'],
        ['Base size', 'num', '16'],
      ],
    ],
    [
      'Shape',
      [
        ['Corner radius', 'num', '4'],
        ['Density', 'sel', 'Comfortable', ['Compact', 'Comfortable', 'Spacious']],
      ],
    ],
  ],
});

/* and the same where the agent adds it, which fills it in or takes away what it does not need */
export const newEmptyFile = newExampleFile;
